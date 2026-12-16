import type { Send } from "../src/lib/service-template-run";

// ── A server that behaves like the platform does for these two applications ──

export class HTTPError extends Error { constructor(readonly status: number, message = "refused") { super(message); } get response() { return { message: this.message, data: {} }; } }
type Fault = { when: (method: string, path: string) => boolean; after?: boolean; error?: Error; times?: number };

export class FakePlatform {
  records: Record<string, Map<string, any>> = { networks: new Map(), services: new Map(), volumes: new Map(), deployments: new Map() };
  runs: any[] = [];
  env = new Map<string, any[]>();
  calls: string[] = [];
  faults: Fault[] = [];
  db = { root: "", user: "", password: "" };
  site = { connected: "", admin: "", installs: 0, title: "" };
  createdUsers = 0;
  /** What a run ends as, by operation, once. */
  outcomes: Record<string, string> = {};
  private n = 0;

  ops = {
    mariadb: {
      operations: {
        "admin.password": { fields: { password: { type: "password_random", required: true } } },
        "user.create": { hidden: true, fields: { username: { type: "text", required: true }, password: { type: "password_random", required: true }, create_database: { type: "boolean", default: true } } },
        "password.change": { hidden: true, fields: { username: { type: "text", required: true }, password: { type: "password_random", required: true } } },
      },
      tables: { users: { columns: { username: {} }, actions: { "user.create": {} }, row_actions: { "password.change": { bind: { username: "username" } } } } },
    },
    wordpress: {
      operations: {
        "site.configure": { fields: { database: { type: "service", required: true }, database_name: { type: "text", required: true }, database_user: { type: "text", required: true }, database_password: { type: "password", required: true } } },
        "site.install": { fields: { title: { type: "text", required: true }, site_url: { type: "url", required: true }, username: { type: "text", required: true }, email: { type: "email", required: true }, password: { type: "password_random", required: true } } },
      },
    },
  } as Record<string, any>;

  connected() { return !!this.db.password && this.site.connected === this.db.password; }
  inspect(runtime: string) {
    if (runtime === "mariadb") { const up = !!this.db.root; return { status: "ready", operations: { "admin.password": { available: true }, "user.create": { available: up }, "password.change": { available: up } }, tables: { users: { available: up } } }; }
    return { status: "ready", operations: { "site.configure": { available: true }, "site.install": { available: this.connected() && !this.site.installs, reason: "Not now." } } };
  }
  healthy(runtime: string) { return runtime === "mariadb" ? !!this.db.root : this.site.installs > 0 && this.connected(); }
  perform(operation: string, v: any): [string, string] {
    if (operation === "admin.password") { this.db.root = v.password; return ["succeeded", ""]; }
    if (operation === "user.create") { if (this.db.user) return ["failed", "This username already exists."]; this.db.user = v.username; this.db.password = v.password; this.createdUsers++; return ["succeeded", ""]; }
    if (operation === "password.change") { this.db.password = v.password; return ["succeeded", ""]; }
    if (operation === "site.configure") { if (v.database !== "blog-db.blog.internal:3306" || v.database_password !== this.db.password) return ["failed", "Could not connect."]; this.site.connected = v.database_password; return ["succeeded", ""]; }
    this.site.installs++; this.site.admin = v.password; this.site.title = v.title; return ["succeeded", ""];
  }

  send: Send = async (path, options) => {
    const { method } = options;
    this.calls.push(`${method} ${path}`);
    const fault = this.faults.find((f) => (f.times ?? 1) > 0 && f.when(method, path));
    if (fault) fault.times = (fault.times ?? 1) - 1;
    const error = fault?.error ?? Object.assign(new Error("offline"), { status: 0 });
    if (fault && !fault.after) throw error;
    const result = this.handle(method, path, options.body as any, options.query as any);
    if (fault) throw error;
    return structuredClone(result) as any;
  };

  handle(method: string, path: string, body: any, query: any): any {
    const record = path.match(/^\/api\/collections\/(\w+)\/records(?:\/(\w+))?$/);
    if (record) {
      const [, collection, id] = record; const rows = this.records[collection];
      if (method === "POST") {
        if (rows.has(body.id) || [...rows.values()].some((r) => r.name === body.name)) throw new HTTPError(400, "The name is taken.");
        const runtime = body.runtime; rows.set(body.id, { ...body, ...(collection === "services" ? { port: runtime === "mariadb" ? 3306 : 8080, url: runtime === "mariadb" ? "" : `https://${body.name}.acme.example` } : {}) });
        return rows.get(body.id);
      }
      if (id && !rows.has(id)) throw new HTTPError(404);
      if (method === "DELETE") {
        if (collection === "volumes" && rows.get(id).service) throw new HTTPError(400, "Detach this volume first.");
        if (collection === "networks" && [...this.records.services.values()].some((s) => s.network === id)) throw new HTTPError(400, "Services are in it.");
        rows.delete(id);
        if (collection === "services") for (const v of this.records.volumes.values()) if (v.service === id) v.service = "";
        return undefined;
      }
      if (id) return rows.get(id);
      const [, field, value] = query.filter.match(/^(\w+) = '(\w+)'$/);
      const items = [...rows.values()].filter((r) => r[field] === value).reverse();
      if (collection === "deployments") for (const d of items) if (d.status === "rolling_out" && this.healthy(this.records.services.get(d.service).runtime)) d.status = "succeeded";
      return { items: items.slice(0, query.perPage) };
    }
    const [, id, rest] = path.match(/^\/api\/services\/(\w+)\/(.+)$/)!;
    const service = this.records.services.get(id); if (!service) throw new HTTPError(404);
    const deployed = [...this.records.deployments.values()].some((d) => d.service === id);
    if (rest === "env") { if (method === "PUT") { const old = this.env.get(id) ?? []; this.env.set(id, body.vars.map((v: any) => ({ ...v, value: v.value ?? old.find((o: any) => o.key === v.key)?.value, immutable: v.key === "LOCKED" }))); } return { vars: this.env.get(id) ?? [] }; }
    if (rest === "deploy") { const d = { id: `d${++this.n}`, service: id, status: "rolling_out" }; this.records.deployments.set(d.id, d); return d; }
    if (rest === "operation-runs") return { items: this.runs.filter((r) => r.service === id).reverse().slice(0, 20) };
    if (rest.startsWith("operation-runs/")) { const run = this.runs.find((r) => r.id === rest.split("/")[1]); if (run.status === "running") [run.status] = [run.next]; return run; }
    if (!deployed) throw new HTTPError(409, "Waiting for a cell.");
    const op = this.ops[service.runtime];
    if (rest === "operations") return { descriptor: { protocol: 1, ...op }, descriptor_hash: "h", runtime_version: "v" };
    if (rest === "operations/inspect") return this.inspect(service.runtime);
    if (rest === "operation-tables/users/read") return { rows: this.db.user ? [{ id: "7", revision: "r1", values: { username: this.db.user }, actions: { "password.change": { available: true } } }] : [] };
    const operation = rest.match(/^operations\/([\w.]+)\/invoke$/)![1];
    const same = this.runs.find((r) => r.request_key === body.request_key); if (same) return same;
    if (op.operations[operation].hidden && body.context?.action !== operation) throw new HTTPError(400, "A table context is required.");
    if (operation === "password.change" && (body.context.row_key !== "7" || "username" in body.values)) throw new HTTPError(409, "stale");
    if (!this.inspect(service.runtime).operations[operation as never]) throw new HTTPError(400);
    const forced = this.outcomes[operation]; delete this.outcomes[operation];
    const [status, message] = forced === "failed" ? ["failed", "Try again."] : this.perform(operation, body.values);
    const run = { id: `o${++this.n}`, service: id, operation, request_key: body.request_key, status: "running", next: forced ?? status, events: [{ type: status === "failed" ? "error" : "result", message }] };
    this.runs.push(run); return run;
  }
}
