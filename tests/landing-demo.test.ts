import { beforeEach, describe, expect, test } from "bun:test";
import { javascriptLanguage, jsxLanguage, tsxLanguage, typescriptLanguage } from "@codemirror/lang-javascript";
import { demoDraftTTL, demoServiceName, readDemoDraft, saveDemoDraft, takeDemoDraft } from "../src/lib/demo-draft";
const { demoLanguage, demoRoutes } = await import("../src/landing-editor");

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  },
});

const draft = { runtime: "rt1", source_filename: "server.ts", source_code: "console.log(1)\n", build_script: "bun add elysia@rc", entrypoint: "bun server.ts" };

describe("landing demo draft", () => {
  beforeEach(() => store.clear());

  test("goes from the landing page to the console once", () => {
    expect(saveDemoDraft(draft, 1000)).toBe(true);
    expect(readDemoDraft(2000)).toEqual(draft);
    expect(takeDemoDraft(2000)).toEqual(draft);
    expect(takeDemoDraft(2000)).toBeNull();
  });

  test("is dropped after a day", () => {
    saveDemoDraft(draft, 0);
    expect(readDemoDraft(demoDraftTTL - 1)).toEqual(draft);
    expect(readDemoDraft(demoDraftTTL)).toBeNull();
    expect(store.size).toBe(0);
  });

  test("ignores and drops anything that isn't a whole draft", () => {
    store.set("angelbase.demo-draft", "{not json");
    expect(readDemoDraft()).toBeNull();
    saveDemoDraft({ ...draft, runtime: "" });
    expect(readDemoDraft()).toBeNull();
    expect(store.size).toBe(0);
  });

  test("names the service demo, or the first free demo-N", () => {
    expect(demoServiceName([])).toBe("demo");
    expect(demoServiceName(["api", "web"])).toBe("demo");
    expect(demoServiceName(["demo"])).toBe("demo-2");
    expect(demoServiceName(["demo", "demo-2", "demo-4"])).toBe("demo-3");
  });
});

describe("landing demo editor", () => {
  test("lists the routes the code declares, as the backend does", () => {
    const code = "new Elysia()\n  .get(\"/\", () => 1)\n  .get('/hello/:name', h)\n  .post(\n    `/echo`,\n    {}, h)\n  .all(\"/any\", h)\n  .listen(3000)\n.get(variable)";
    expect(demoRoutes(code)).toEqual([
      { method: "GET", path: "/" },
      { method: "GET", path: "/hello/:name" },
      { method: "POST", path: "/echo" },
      { method: "ANY", path: "/any" },
    ]);
    expect(demoRoutes(Array.from({ length: 12 }, (_, i) => `.get("/${i}")`).join("\n"))).toHaveLength(8);
  });

  test("picks TypeScript and JSX from the file extension", () => {
    const lang = (name: string) => demoLanguage(name).language;
    expect(lang("server.ts")).toBe(typescriptLanguage);
    expect(lang("server.mts")).toBe(typescriptLanguage);
    expect(lang("SERVER.TS")).toBe(typescriptLanguage);
    expect(lang("app.tsx")).toBe(tsxLanguage);
    expect(lang("app.jsx")).toBe(jsxLanguage);
    expect(lang("server.js")).toBe(javascriptLanguage);
  });
});
