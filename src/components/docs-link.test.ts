import { describe, expect, test } from "bun:test";
import { runtimeDocsPath } from "./docs-link";

describe("runtimeDocsPath", () => {
  test("returns a runtimes path for a documented runtime slug", () => {
    expect(runtimeDocsPath({ slug: "node-24" })).toBe("runtimes/node-24/");
    expect(runtimeDocsPath({ slug: "go", application: false })).toBe("runtimes/go/");
  });

  test("returns an applications path for a documented application slug", () => {
    expect(runtimeDocsPath({ slug: "wordpress", application: true })).toBe("applications/wordpress/");
  });

  test("returns nothing when there is no matching user-docs page", () => {
    expect(runtimeDocsPath({ slug: "mystery-runtime" })).toBeUndefined();
    expect(runtimeDocsPath({ slug: "mystery-app", application: true })).toBeUndefined();
    expect(runtimeDocsPath({ application: true })).toBeUndefined();
    expect(runtimeDocsPath()).toBeUndefined();
  });
});
