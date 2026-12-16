import path from "node:path";
import { describe, expect, it } from "vitest";
import { requestPathname, resolveStaticPath } from "../../src/server/static.js";

describe("resolveStaticPath", () => {
  const root = path.resolve("public");

  it("maps a URL under the prefix to a file in the root", () => {
    expect(resolveStaticPath(root, "/project/", "/project/web_graphics/project.html")).toBe(
      path.join(root, "web_graphics", "project.html"),
    );
  });

  it("rejects paths outside the prefix or escaping the root", () => {
    expect(resolveStaticPath(root, "/project/", "/other/project.html")).toBeNull();
    expect(resolveStaticPath(root, "/project/", "/project/%2e%2e/package.json")).toBeNull();
  });
});

describe("requestPathname", () => {
  it("drops the query and returns null for a target that is not a URL path", () => {
    expect(requestPathname("/project/simulator?x=1")).toBe("/project/simulator");
    expect(requestPathname(undefined)).toBe("/");
    expect(requestPathname("//")).toBeNull();
  });
});
