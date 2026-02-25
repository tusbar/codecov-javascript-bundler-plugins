import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import fs from "node:fs/promises";
import { runTurbopackBundleAnalysis } from "../nextJSTurbopackBundleAnalysisPlugin";

// Mock fs/promises
vi.mock("node:fs/promises");

// Mock the utility modules
vi.mock("../utils/collectBuildAssets", () => ({
  collectBuildAssets: vi.fn().mockResolvedValue([
    {
      name: "static/chunks/main-abc123.js",
      size: 1000,
      gzipSize: 500,
      normalized: "static/chunks/main-*.js",
    },
  ]),
}));

vi.mock("../utils/buildChunksFromManifests", () => ({
  buildChunksFromManifests: vi.fn().mockReturnValue([
    {
      id: "static/chunks/main-abc123",
      uniqueId: "0-static/chunks/main-abc123",
      entry: true,
      initial: true,
      files: ["static/chunks/main-abc123.js"],
      names: ["__rootMainFiles"],
      dynamicImports: [],
    },
  ]),
}));

// Track mock Output instances
const mockOutputInstance = {
  start: vi.fn(),
  setPlugin: vi.fn(),
  end: vi.fn(),
  write: vi.fn().mockResolvedValue(undefined),
  bundleStatsToJson: vi.fn().mockReturnValue("{}"),
  setBundleName: vi.fn(),
  get bundleName() {
    return "test-bundle";
  },
  assets: undefined as unknown[] | undefined,
  chunks: undefined as unknown[] | undefined,
  modules: undefined as unknown[] | undefined,
  bundler: undefined as { name: string; version: string } | undefined,
  outputPath: undefined as string | undefined,
  dryRun: false,
  version: "3",
  metaFramework: "turbopack",
};

vi.mock("@codecov/bundler-plugin-core", async () => {
  const actual = await vi.importActual<
    // eslint-disable-next-line @typescript-eslint/consistent-type-imports
    typeof import("@codecov/bundler-plugin-core")
  >("@codecov/bundler-plugin-core");
  return {
    ...actual,
    Output: vi.fn().mockImplementation(function (
      this: typeof mockOutputInstance,
      opts: { dryRun: boolean },
    ) {
      mockOutputInstance.dryRun = opts.dryRun;
      Object.assign(this, mockOutputInstance);
      return this;
    }),
  };
});

// Mock createRequire for next/package.json resolution
vi.mock("node:module", () => ({
  createRequire: () => ({
    resolve: () => "/project/node_modules/next/package.json",
  }),
}));

const mockSentryConfig = {
  sentryClient: { flush: vi.fn().mockResolvedValue(undefined) },
  sentryScope: { setTag: vi.fn(), addBreadcrumb: vi.fn() },
};

const baseOptions = {
  apiUrl: "https://api.codecov.io",
  bundleName: "test-bundle",
  debug: false,
  dryRun: false,
  enableBundleAnalysis: true,
  retryCount: 3,
  uploadToken: "test-token",
  telemetry: false,
};

describe("runTurbopackBundleAnalysis", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Reset mock output instance
    mockOutputInstance.assets = undefined;
    mockOutputInstance.chunks = undefined;
    mockOutputInstance.modules = undefined;
    mockOutputInstance.bundler = undefined;
    mockOutputInstance.outputPath = undefined;
    mockOutputInstance.dryRun = false;

    // BUILD_ID exists
    (fs.access as Mock).mockResolvedValue(undefined);

    // build-manifest.json
    (fs.readFile as Mock).mockImplementation((filePath: string) => {
      if (typeof filePath === "string") {
        if (filePath.includes("build-manifest.json")) {
          return Promise.resolve(
            JSON.stringify({
              pages: { "/": ["static/chunks/main-abc123.js"] },
              rootMainFiles: ["static/chunks/main-abc123.js"],
            }),
          );
        }
        if (filePath.includes("app-build-manifest.json")) {
          return Promise.reject(new Error("not found"));
        }
        if (filePath.includes("next/package.json")) {
          return Promise.resolve(JSON.stringify({ version: "15.1.0" }));
        }
      }
      return Promise.reject(new Error("unknown file"));
    });
  });

  it("should run analysis and call output.write", async () => {
    await runTurbopackBundleAnalysis({
      options: baseOptions,
      distDir: ".next",
      pluginName: "@codecov/nextjs-turbopack-plugin",
      pluginVersion: "0.0.1",
      sentryConfig: mockSentryConfig as never,
    });

    expect(mockOutputInstance.start).toHaveBeenCalled();
    expect(mockOutputInstance.setPlugin).toHaveBeenCalledWith(
      "@codecov/nextjs-turbopack-plugin",
      "0.0.1",
    );
    expect(mockOutputInstance.end).toHaveBeenCalled();
    expect(mockOutputInstance.write).toHaveBeenCalled();
  });

  it("should abort if BUILD_ID is missing", async () => {
    (fs.access as Mock).mockRejectedValue(new Error("ENOENT"));

    await runTurbopackBundleAnalysis({
      options: baseOptions,
      distDir: ".next",
      pluginName: "@codecov/nextjs-turbopack-plugin",
      pluginVersion: "0.0.1",
      sentryConfig: mockSentryConfig as never,
    });

    expect(mockOutputInstance.start).not.toHaveBeenCalled();
    expect(mockOutputInstance.write).not.toHaveBeenCalled();
  });

  it("should abort if build-manifest.json cannot be read", async () => {
    (fs.readFile as Mock).mockRejectedValue(new Error("ENOENT"));

    await runTurbopackBundleAnalysis({
      options: baseOptions,
      distDir: ".next",
      pluginName: "@codecov/nextjs-turbopack-plugin",
      pluginVersion: "0.0.1",
      sentryConfig: mockSentryConfig as never,
    });

    // start was called but write should not have been
    expect(mockOutputInstance.write).not.toHaveBeenCalled();
  });

  it("should write stats file on dry run", async () => {
    (fs.writeFile as Mock).mockResolvedValue(undefined);

    await runTurbopackBundleAnalysis({
      options: { ...baseOptions, dryRun: true },
      distDir: ".next",
      pluginName: "@codecov/nextjs-turbopack-plugin",
      pluginVersion: "0.0.1",
      sentryConfig: mockSentryConfig as never,
    });

    expect(fs.writeFile).toHaveBeenCalled();
    // Should NOT call output.write for dry runs
    expect(mockOutputInstance.write).not.toHaveBeenCalled();
  });

  it("should handle missing app-build-manifest.json gracefully", async () => {
    // app-build-manifest.json already rejects in default mock setup
    await runTurbopackBundleAnalysis({
      options: baseOptions,
      distDir: ".next",
      pluginName: "@codecov/nextjs-turbopack-plugin",
      pluginVersion: "0.0.1",
      sentryConfig: mockSentryConfig as never,
    });

    // Should still complete successfully
    expect(mockOutputInstance.write).toHaveBeenCalled();
  });
});
