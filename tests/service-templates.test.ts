import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import type { Model } from "../src/lib/pb";
import type { OperationField } from "../src/lib/operation-fields";
import { defaultPlacement, recommendedPlacement, remainingLimits, computeProblem, storageProblem } from "../src/lib/service-plan";
import { generateTemplateSecrets, initialInputs, inputProblem, isDeployStep, operationProblem, resolveTemplateValue, serviceOrder, templateNameProblem, templateProblems, usableTemplates, type ServiceTemplate } from "../src/lib/service-templates";
import { listJournals, newJournal, removeJournal, saveJournal, TemplateRunError, TemplateRunner, type TemplateJournal } from "../src/lib/service-template-run";

import { FakePlatform, HTTPError } from "./fake-platform";

// Definitions live in the runtimes repository, and the cases both sides must agree on in the backend's.
const runtimes = new URL("../../runtimes/", import.meta.url).pathname;
const casesFile = new URL("../../backend/internal/platform/testdata/service_templates.json", import.meta.url).pathname;
const wordpress = JSON.parse(readFileSync(new URL("./wordpress-template.json", import.meta.url), "utf8")) as ServiceTemplate;

/** Sets or removes the value at a path such as /steps/1/label. */
function editAt(target: any, path: string, value?: unknown) {
  const parts = path.split("/").slice(1);
  const last = parts.pop()!;
  const parent = parts.reduce((node, part) => node[part], target);
  if (value !== undefined) parent[last] = value;
  else if (Array.isArray(parent)) parent.splice(Number(last), 1);
  else delete parent[last];
}

describe("definitions", () => {
  test.skipIf(!existsSync(casesFile))("the backend and the console refuse the same definitions", () => {
    const { base, cases } = JSON.parse(readFileSync(casesFile, "utf8")) as { base: object; cases: { name: string; set?: Record<string, unknown>; remove?: string[]; problem: string }[] };
    for (const c of cases) {
      const template = structuredClone(base) as ServiceTemplate;
      for (const [path, value] of Object.entries(c.set ?? {})) editAt(template, path, value);
      for (const path of c.remove ?? []) editAt(template, path);
      expect([c.name, usableTemplates([template]).length]).toEqual([c.name, c.problem ? 0 : 1]);
      let problems: string | undefined;
      try { problems = templateProblems(template).join(" "); } catch { /* Parts are missing. */ }
      if (problems !== undefined) expect(`${c.name}: ${problems}`).toContain(c.problem);
    }
  });
  test("one the console doesn't understand hides only itself", () => {
    const newer = { ...wordpress, name: "newer", format: 2 };
    expect(usableTemplates([null, 1, "x", [], {}, { format: 1 }, newer, wordpress]).map((t) => t.name)).toEqual(["wordpress"]);
    expect(usableTemplates(undefined)).toEqual([]);
    expect(usableTemplates({ items: [wordpress] })).toEqual([]);
  });
  test("services are listed in their own order, which the database doesn't keep", () => {
    const { db, web } = wordpress.services;
    expect(serviceOrder({ ...wordpress, services: { db, web } })).toEqual(["web", "db"]);
    expect(serviceOrder({ ...wordpress, service_order: undefined })).toEqual(Object.keys(wordpress.services));
  });
  test("placeholders are replaced once and never read again", () => {
    const context = { inputs: { title: "${generate.secret}" }, generate: { secret: "hunter2" }, services: {} };
    expect(resolveTemplateValue("a ${inputs.title}", context)).toBe("a ${generate.secret}");
    expect(() => resolveTemplateValue("${services.db.host}", context)).toThrow();
  });
  test("secrets that offer generation are filled in without asking", () => {
    const inputs = initialInputs(wordpress);
    expect(inputs.password).toHaveLength(20);
    expect(inputs.title).toBe("");
    expect(inputs.password).not.toBe(initialInputs(wordpress).password);
    expect(generateTemplateSecrets(wordpress).db_password).toMatch(/^[A-Za-z0-9]{32}$/);
  });
  test("a field that offers generation can't be left to the user", () => {
    const fields: Record<string, OperationField> = { password: { type: "password_random", label: "Password", required: true }, name: { type: "text", label: "Name", required: true } };
    expect(operationProblem(wordpress, "op", { fields }, { name: "a" })).toContain("needs password");
    expect(operationProblem(wordpress, "op", { fields }, { name: "a", password: "fixed" })).toContain("generated");
    expect(operationProblem(wordpress, "op", { fields }, { name: "${generate.db_root}", password: "${generate.db_root}" })).toContain("show a password");
    expect(operationProblem(wordpress, "op", { fields }, { name: "a", password: "${generate.db_root}" })).toBe("");
  });
  test("names and inputs are checked before anything is created", () => {
    const taken = { services: ["shop-db"], volumes: ["site-data"], networks: ["blog"] };
    expect(templateNameProblem(wordpress, "shop", taken, true)).toContain("shop-db");
    expect(templateNameProblem(wordpress, "site", taken, true)).toContain("site-data");
    expect(templateNameProblem(wordpress, "blog", taken, true)).toContain("network");
    expect(templateNameProblem(wordpress, "blog", taken, false)).toBe("");
    expect(templateNameProblem(wordpress, "b", taken, true)).toContain("3 characters");
    expect(inputProblem(wordpress.inputs.email, "nope")).toContain("valid");
    expect(inputProblem(wordpress.inputs.password, "short")).toContain("8");
    expect(inputProblem(wordpress.inputs.title, " ")).toContain("Enter");
  });

  test.skipIf(!existsSync(`${runtimes}templates`))("the runtimes repository's templates work here", () => {
    const templates = readdirSync(`${runtimes}templates`).map((name) => JSON.parse(readFileSync(`${runtimes}templates/${name}/template.json`, "utf8")) as ServiceTemplate);
    expect(templates.find((t) => t.name === "wordpress")).toEqual(wordpress); // The runner's tests use this copy.
    for (const template of templates) {
      expect(templateProblems(template)).toEqual([]);
      for (const step of template.steps) {
        if (isDeployStep(step)) continue;
        const runtime = template.services[step.on].runtime;
        // The manifest says where the descriptor is installed; Odoo's folder is odoo, not odoo-20.
        const manifest = JSON.parse(readFileSync(`${runtimes}catalog/${runtime}/runtime.json`, "utf8"));
        const source = manifest.files.find((f: { path: string }) => /^\/usr\/local\/share\/angelbase\/[^/]+\/descriptor\.json$/.test(f.path)).source;
        const descriptor = JSON.parse(readFileSync(`${runtimes}catalog/${runtime}/${source}`, "utf8"));
        expect(operationProblem(template, step.run, descriptor.operations[step.run], step.values)).toBe("");
        if (!step.if_exists) continue;
        const row = descriptor.tables[step.table!].row_actions[step.if_exists.run];
        expect(operationProblem(template, step.if_exists.run, descriptor.operations[step.if_exists.run], step.if_exists.values, Object.keys(row.bind))).toBe("");
      }
    }
  });
});

test("sizing picks the first tier that fits and reports limits", () => {
  const model = (id: string, sizes: number[], runtimes: string[]) => ({ id, tiers: sizes.map((memory_mb) => ({ id: `${id}${memory_mb}`, cpu: 1, memory_mb })), runtimes: runtimes.map((r) => ({ id: r })) }) as unknown as Model;
  const models = [model("a", [256], ["x"]), model("b", [512, 2048], ["x", "y"])];
  expect(defaultPlacement(models, "x")?.tier.id).toBe("a256");
  expect(defaultPlacement(models, "x", { min_memory_mb: 1024 })?.tier.id).toBe("b2048");
  expect(defaultPlacement(models, "z")).toBeUndefined();
  expect(recommendedPlacement(models, "x", undefined, { min_memory_mb: 512 })?.tier.id).toBe("b512");
  expect(recommendedPlacement(models, "y", { min_memory_mb: 1024 }, { min_memory_mb: 512 })?.tier.id).toBe("b2048");
  expect(recommendedPlacement(models, "x", undefined, { min_memory_mb: 4096 })?.tier.id).toBe("a256"); // No tier has it: still usable.
  expect(recommendedPlacement(models, "x")?.tier.id).toBe("a256");
  models[1].tiers[1].cpu = 2;
  expect(recommendedPlacement(models, "x", undefined, { min_cpu: 2, min_memory_mb: 512 })?.tier.id).toBe("b2048");
  expect(recommendedPlacement(models, "x", undefined, { min_cpu: 4 })?.tier.id).toBe("a256");
  const left = remainingLimits({ limits: { cpu: 2, storage_mb: 100 }, used: { cpu: 1.5, storage_mb: 50 } } as any);
  expect(left.networks).toBeUndefined();
  expect(computeProblem(left, 1, 1)).toContain("left");
  expect(computeProblem(left, 0.5, 99999)).toBe("");
  expect(storageProblem(left, 51)).toContain("volume space");
});

const inputs = { title: "My blog", username: "admin", email: "me@example.com", password: "correct-horse-battery" };
function plan(template: ServiceTemplate = wordpress, reuse = false): TemplateJournal {
  const volume = (name: string) => ({ name, pool: "p", size_mb: 1024, mount_path: "data" });
  return newJournal({
    account: "u", namespace: "n", name: "blog", template,
    network: reuse ? { reuse: { id: "existingnetwork", name: "blog", ip_range: "10.10.0.0/16", region: "r" } } : { ip_range: "10.10.0.0/16", region: "r" },
    services: { web: { name: "blog", runtime: "wordpress", tier: "t", type: "web", defaults: {}, volume: volume("blog-data") }, db: { name: "blog-db", runtime: "mariadb", tier: "t", type: "private", defaults: {}, volume: volume("blog-db-data") } },
  });
}
class MemoryStore { map = new Map<string, string>(); get length() { return this.map.size; } key(i: number) { return [...this.map.keys()][i] ?? null; } getItem(k: string) { return this.map.get(k) ?? null; } setItem(k: string, v: string) { this.map.set(k, v); } removeItem(k: string) { this.map.delete(k); } }
function runner(platform: FakePlatform, journal: TemplateJournal, store = new MemoryStore(), values: Record<string, string> | undefined = inputs, signal?: AbortSignal) {
  let clock = 0;
  return new TemplateRunner({ journal, send: platform.send, inputs: values, save: (j) => saveJournal(j, store), sleep: async (ms) => { clock += ms; }, now: () => clock, signal });
}
const reload = (journal: TemplateJournal) => JSON.parse(JSON.stringify(journal)) as TemplateJournal;
function expectWorking(p: FakePlatform) {
  expect(p.site.installs).toBe(1); expect(p.createdUsers).toBe(1); expect(p.connected()).toBe(true); expect(p.site.admin).toBe(inputs.password);
  expect([p.records.networks.size, p.records.services.size, p.records.volumes.size]).toEqual([1, 2, 2]);
  expect([...p.records.deployments.values()].map((d) => d.status)).not.toContain("rolling_out");
}

describe("running a template", () => {
  test("creates, deploys without waiting, sets up and finishes healthy", async () => {
    const p = new FakePlatform(); const journal = plan();
    await runner(p, journal).run();
    expectWorking(p);
    expect(p.records.deployments.size).toBe(2);
    expect(journal.steps.every((s) => s.status === "done")).toBe(true);
    expect(p.site.title).toBe("My blog");
  });

  test("a service built from code gets the chosen repository and the runtime's command", async () => {
    const p = new FakePlatform();
    const journal = plan();
    journal.services.web.source = { repo_url: "https://git.example.com/acme/addons.git", git_secret: "", ref: "20.0", root_dir: "", entrypoint: "angelbase-odoo", port: 8069 };
    await runner(p, journal).run();
    expect(p.records.services.get(journal.services.web.id)).toMatchObject({ name: "blog", repo_url: "https://git.example.com/acme/addons.git", ref: "20.0", entrypoint: "angelbase-odoo" });
    expect(p.records.services.get(journal.services.db.id).repo_url).toBeUndefined();
  });

  test("nothing secret or typed is ever stored", async () => {
    const p = new FakePlatform(); const store = new MemoryStore(); const seen: string[] = [];
    const set = store.setItem.bind(store); store.setItem = (k, v) => { seen.push(v); set(k, v); };
    await runner(p, plan(), store).run();
    expect(seen.length).toBeGreaterThan(10);
    for (const secret of [p.db.root, p.db.password, ...Object.values(inputs)]) for (const text of seen) expect(text).not.toContain(`"${secret}"`);
    const journals = listJournals("u", "n", store);
    expect(journals).toHaveLength(1); expect(listJournals("other", "n", store)).toHaveLength(0); expect(listJournals("u", "other", store)).toHaveLength(0);
    removeJournal(journals[0], store); expect(store.length).toBe(0);
  });

  // Every write, lost on the way there and on the way back, then continued in a new tab.
  const writes: [string, (m: string, path: string) => boolean][] = [
    ["network", (m, u) => m === "POST" && u.includes("networks/records")], ["service", (m, u) => m === "POST" && u.includes("services/records")], ["volume", (m, u) => m === "POST" && u.includes("volumes/records")],
    ["deploy", (m, u) => m === "POST" && u.endsWith("/deploy")], ...["admin.password", "user.create", "site.configure", "site.install"].map((op): [string, (m: string, path: string) => boolean] => [op, (m, u) => u.endsWith(`${op}/invoke`)]),
  ];
  for (const [name, when] of writes) for (const after of [false, true]) test(`${name} interrupted ${after ? "after" : "before"} it was accepted`, async () => {
    const p = new FakePlatform(); const journal = plan(); const stop = new AbortController();
    p.faults.push({ when: (m, u) => { const hit = when(m, u); if (hit) queueMicrotask(() => stop.abort()); return hit; }, after });
    await expect(runner(p, journal, undefined, inputs, stop.signal).run()).rejects.toThrow();
    const next = runner(p, reload(journal), undefined, {});
    await next.settle();
    next.setInputs(Object.fromEntries(next.remainingInputs().map((k) => [k, inputs[k as keyof typeof inputs]])));
    await next.run();
    expectWorking(p);
    expect(p.records.deployments.size).toBe(2);
  });

  test("a reload between any two steps still ends with one working site", async () => {
    for (let at = 1; at < 6; at++) for (let again = at; again < 6; again++) {
      const p = new FakePlatform(); let journal = plan();
      for (const point of again === at ? [at] : [at, again]) {
        const stop = new AbortController(); let clock = 0;
        const run = new TemplateRunner({ journal, send: p.send, inputs, signal: stop.signal, sleep: async (ms) => { clock += ms; }, now: () => clock, save: (j) => { if (j.steps.filter((s) => s.status === "done").length >= point) stop.abort(); } });
        await run.run().catch(() => {});
        journal = reload(journal);
      }
      await runner(p, journal).run();
      expectWorking(p);
    }
  });

  test("an installed site is recognised without asking for anything again", async () => {
    const p = new FakePlatform(); const journal = plan();
    p.faults.push({ when: (m, u) => m === "GET" && u.includes("/operation-runs") && p.site.installs > 0, times: 1, error: new HTTPError(403) });
    await expect(runner(p, journal).run()).rejects.toThrow();
    const next = runner(p, reload(journal), undefined, {});
    await next.settle();
    expect(next.remainingInputs()).toEqual([]);
    await next.run(); expectWorking(p);
  });

  test("a failed action can be retried with changed details", async () => {
    const p = new FakePlatform(); p.outcomes["site.install"] = "failed"; const journal = plan(); const run = runner(p, journal);
    await expect(run.run()).rejects.toThrow("Try again.");
    expect(run.remainingInputs()).toEqual(["title", "username", "email", "password"]);
    run.setInputs({ title: "Better title" }); await run.run();
    expectWorking(p); expect(p.site.title).toBe("Better title");
  });

  test("an unclear result isn't repeated unless the row can be checked", async () => {
    const p = new FakePlatform(); p.outcomes["user.create"] = "unknown";
    await runner(p, plan()).run(); expectWorking(p);
    const q = new FakePlatform(); q.outcomes["site.install"] = "unknown"; const run = runner(q, plan());
    await expect(run.run()).rejects.toThrow("isn't clear"); await expect(run.run()).rejects.toThrow("isn't clear");
    expect(q.site.installs).toBe(1);
  });

  test("a refused create leaves nothing behind", async () => {
    const p = new FakePlatform(); p.records.volumes.set("other", { name: "blog-db-data" });
    const error = await runner(p, plan()).run().catch((e) => e);
    expect(error).toBeInstanceOf(TemplateRunError); expect(error.rolledBack).toBe(true);
    expect([p.records.networks.size, p.records.services.size, [...p.records.volumes.keys()].join()]).toEqual([0, 0, "other"]);
  });

  test("a failed deployment stops the run, and retrying deploys again", async () => {
    const p = new FakePlatform(); const healthy = p.healthy.bind(p); const run = runner(p, plan());
    const inspect = p.inspect.bind(p); let broken = true;
    p.inspect = (r) => { if (broken && r === "wordpress") { [...p.records.deployments.values()].at(-1).status = "failed"; } return inspect(r); };
    p.healthy = healthy;
    await expect(run.run()).rejects.toThrow(); broken = false;
    await run.run(); expect(p.records.deployments.size).toBe(3); expectWorking({ ...p, connected: () => p.connected() } as FakePlatform);
  });

  test("waiting has a limit", async () => {
    const p = new FakePlatform(); p.inspect = () => ({ status: "starting", operations: {} }) as any;
    await expect(runner(p, plan()).run()).rejects.toThrow("isn't ready");
  });

  test("removing takes only what the run made", async () => {
    const p = new FakePlatform(); const journal = plan(); await runner(p, journal).run();
    expect(await runner(p, journal).deleteCreated()).toEqual([]);
    expect([p.records.networks.size, p.records.services.size, p.records.volumes.size]).toEqual([0, 0, 0]);
    const q = new FakePlatform(); q.records.networks.set("existingnetwork", { name: "blog" }); const reused = plan(wordpress, true);
    await runner(q, reused).run(); await runner(q, reused).deleteCreated();
    expect(q.records.networks.size).toBe(1);
    const r = new FakePlatform(); const shared = plan(); await runner(r, shared).run(); r.records.services.set("theirs", { name: "theirs", network: shared.network.id });
    expect(await runner(r, shared).deleteCreated()).toEqual(["blog"]);
  });

  test("a password in a variable is replaced with the database's, and locked ones are kept", async () => {
    const template = structuredClone(wordpress); // The site reads its password from a variable here.
    template.services.web.env = { DATABASE_URL: { secret: true, value: "mysql://wordpress:${generate.db_password}@${services.db.endpoint}/wordpress" }, LOCKED: { secret: true, value: "${inputs.password}" } };
    template.steps = [template.steps[0], template.steps[2], template.steps[3], template.steps[1], ...template.steps.slice(4)];
    expect(templateProblems(template)).toEqual([]);
    const p = new FakePlatform(); const journal = plan(template); const stop = new AbortController();
    p.faults.push({ when: (_m, u) => { const hit = u.endsWith("/deploy") && p.records.deployments.size === 1; if (hit) queueMicrotask(() => stop.abort()); return hit; } });
    await expect(runner(p, journal, undefined, inputs, stop.signal).run()).rejects.toThrow();
    const first = p.db.password;
    await runner(p, reload(journal), undefined, { ...inputs, password: "another-password" }).run();
    const vars = Object.fromEntries(p.env.get(journal.services.web.id)!.map((v) => [v.key, v.value]));
    expect(p.db.password).not.toBe(first);
    expect(vars.DATABASE_URL).toBe(`mysql://wordpress:${p.db.password}@blog-db.blog.internal:3306/wordpress`);
    expect(vars.LOCKED).toBe(inputs.password);
  });
});
