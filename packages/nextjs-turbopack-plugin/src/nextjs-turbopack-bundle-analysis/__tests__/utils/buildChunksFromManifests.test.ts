import { describe, it, expect } from "vitest";
import { buildChunksFromManifests } from "../../utils/buildChunksFromManifests";
import {
  type BuildManifest,
  type AppBuildManifest,
} from "../../nextJSTurbopackBundleAnalysisPlugin";

describe("buildChunksFromManifests", () => {
  it("should build chunks from Pages Router manifest", () => {
    const buildManifest: BuildManifest = {
      rootMainFiles: ["static/chunks/main-abc123.js"],
      polyfillFiles: ["static/chunks/polyfills-def456.js"],
      pages: {
        "/": [
          "static/chunks/main-abc123.js",
          "static/chunks/pages/index-ghi789.js",
        ],
        "/about": [
          "static/chunks/main-abc123.js",
          "static/chunks/pages/about-jkl012.js",
        ],
      },
    };

    const chunks = buildChunksFromManifests(buildManifest, null);

    // Unique files: main, polyfills, pages/index, pages/about = 4 chunks
    expect(chunks).toHaveLength(4);

    // main-abc123.js should be an entry chunk with names from root + pages
    const mainChunk = chunks.find((c) => c.files[0]?.includes("main-abc123"));
    expect(mainChunk).toBeDefined();
    expect(mainChunk!.entry).toBe(true);
    expect(mainChunk!.initial).toBe(true);
    expect(mainChunk!.names).toContain("__rootMainFiles");
    expect(mainChunk!.names).toContain("/");
    expect(mainChunk!.names).toContain("/about");
    expect(mainChunk!.dynamicImports).toEqual([]);

    // polyfills should be an entry chunk
    const polyfillChunk = chunks.find((c) => c.files[0]?.includes("polyfills"));
    expect(polyfillChunk).toBeDefined();
    expect(polyfillChunk!.entry).toBe(true);

    // pages/index should NOT be an entry chunk
    const indexChunk = chunks.find((c) => c.files[0]?.includes("pages/index"));
    expect(indexChunk).toBeDefined();
    expect(indexChunk!.entry).toBe(false);
    expect(indexChunk!.names).toContain("/");
  });

  it("should combine Pages Router and App Router manifests", () => {
    const buildManifest: BuildManifest = {
      pages: {
        "/_app": ["static/chunks/framework-abc.js"],
      },
    };
    const appBuildManifest: AppBuildManifest = {
      pages: {
        "/dashboard": [
          "static/chunks/framework-abc.js",
          "static/chunks/app/dashboard-xyz.js",
        ],
      },
    };

    const chunks = buildChunksFromManifests(buildManifest, appBuildManifest);

    // Unique files: framework-abc.js, app/dashboard-xyz.js = 2 chunks
    expect(chunks).toHaveLength(2);

    // framework chunk should reference both /_app and /dashboard
    const frameworkChunk = chunks.find((c) =>
      c.files[0]?.includes("framework"),
    );
    expect(frameworkChunk).toBeDefined();
    expect(frameworkChunk!.names).toContain("/_app");
    expect(frameworkChunk!.names).toContain("/dashboard");
  });

  it("should handle empty manifests", () => {
    const buildManifest: BuildManifest = {
      pages: {},
    };

    const chunks = buildChunksFromManifests(buildManifest, null);

    expect(chunks).toEqual([]);
  });

  it("should set correct id and uniqueId format", () => {
    const buildManifest: BuildManifest = {
      pages: {
        "/": ["static/chunks/page-abc.js"],
      },
    };

    const chunks = buildChunksFromManifests(buildManifest, null);

    expect(chunks[0]!.id).toBe("static/chunks/page-abc");
    expect(chunks[0]!.uniqueId).toBe("0-static/chunks/page-abc");
  });

  it("should handle App Router without Pages Router pages", () => {
    const buildManifest: BuildManifest = {
      rootMainFiles: ["static/chunks/main-abc.js"],
      pages: {},
    };
    const appBuildManifest: AppBuildManifest = {
      pages: {
        "/page": ["static/chunks/app/page-xyz.js"],
        "/layout": [
          "static/chunks/main-abc.js",
          "static/chunks/app/layout-def.js",
        ],
      },
    };

    const chunks = buildChunksFromManifests(buildManifest, appBuildManifest);

    expect(chunks).toHaveLength(3);

    // main-abc.js referenced by rootMainFiles and /layout
    const mainChunk = chunks.find((c) => c.files[0]?.includes("main-abc"));
    expect(mainChunk!.entry).toBe(true);
    expect(mainChunk!.names).toContain("__rootMainFiles");
    expect(mainChunk!.names).toContain("/layout");
  });
});
