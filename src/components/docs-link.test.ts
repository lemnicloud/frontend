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

  test("builds paths for new slugs without a frontend catalog update", () => {
    expect(runtimeDocsPath({ slug: "mystery-runtime" })).toBe("runtimes/mystery-runtime/");
    expect(runtimeDocsPath({ slug: "mystery-app", application: true })).toBe("applications/mystery-app/");
  });

  test("returns nothing when the slug is missing", () => {
    expect(runtimeDocsPath({ application: true })).toBeUndefined();
    expect(runtimeDocsPath()).toBeUndefined();
  });
});
