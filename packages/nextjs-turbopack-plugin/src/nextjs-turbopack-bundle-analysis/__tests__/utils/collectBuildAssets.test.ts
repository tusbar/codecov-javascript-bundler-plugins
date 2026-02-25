import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import path from "node:path";
import fs from "node:fs/promises";
import { getCompressedSize, normalizePath } from "@codecov/bundler-plugin-core";
import {
  collectBuildAssets,
  listFilesRecursively,
} from "../../utils/collectBuildAssets";

vi.mock("node:fs/promises");
vi.mock("@codecov/bundler-plugin-core", async () => {
  const actual = await vi.importActual<
    // eslint-disable-next-line @typescript-eslint/consistent-type-imports
    typeof import("@codecov/bundler-plugin-core")
  >("@codecov/bundler-plugin-core");
  return {
    ...actual,
    getCompressedSize: vi.fn(),
    normalizePath: vi.fn(),
  };
});

describe("collectBuildAssets", () => {
  const mockFileContents = Buffer.from("mock file content");
  const distPath = "/project/.next";
  const staticDir = "/project/.next/static";

  beforeEach(() => {
    vi.clearAllMocks();
    (fs.readFile as Mock).mockResolvedValue(mockFileContents);
    (getCompressedSize as Mock).mockResolvedValue(100);
    (normalizePath as Mock).mockImplementation((name: string) => name);
  });

  it("should collect JS and CSS assets, skipping .map files", async () => {
    const mockEntries = [
      { name: "chunks", isDirectory: () => true, isFile: () => false },
    ];
    const mockChunkFiles = [
      { name: "main-abc123.js", isDirectory: () => false, isFile: () => true },
      {
        name: "main-abc123.js.map",
        isDirectory: () => false,
        isFile: () => true,
      },
      {
        name: "style-def456.css",
        isDirectory: () => false,
        isFile: () => true,
      },
    ];

    (fs.readdir as Mock)
      .mockResolvedValueOnce(mockEntries)
      .mockResolvedValueOnce(mockChunkFiles);

    const assets = await collectBuildAssets(staticDir, distPath);

    // Should have 2 assets (JS + CSS), not the .map
    expect(assets).toHaveLength(2);
    expect(getCompressedSize).toHaveBeenCalledTimes(2);
    expect(normalizePath).toHaveBeenCalledTimes(2);

    // Verify normalizePath was called with "turbopack" meta framework
    expect(normalizePath).toHaveBeenCalledWith(
      expect.any(String),
      "",
      "turbopack",
    );
  });

  it("should return empty array if static dir does not exist", async () => {
    (fs.readdir as Mock).mockRejectedValue(new Error("ENOENT"));

    const assets = await collectBuildAssets(staticDir, distPath);

    expect(assets).toEqual([]);
  });

  it("should compute correct relative names", async () => {
    const mockFiles = [
      {
        name: "main-abc123.js",
        isDirectory: () => false,
        isFile: () => true,
      },
    ];

    (fs.readdir as Mock).mockResolvedValueOnce(mockFiles);

    const assets = await collectBuildAssets(staticDir, distPath);

    expect(assets).toHaveLength(1);
    expect(assets[0]!.name).toBe(
      path.join("static", "main-abc123.js").replace(/\\/g, "/"),
    );
    expect(assets[0]!.size).toBe(mockFileContents.byteLength);
    expect(assets[0]!.gzipSize).toBe(100);
  });
});

describe("listFilesRecursively", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should list all files recursively", async () => {
    const mockTopLevel = [
      { name: "file1.js", isDirectory: () => false, isFile: () => true },
      { name: "subdir", isDirectory: () => true, isFile: () => false },
    ];
    const mockSubDir = [
      { name: "file2.css", isDirectory: () => false, isFile: () => true },
    ];

    (fs.readdir as Mock)
      .mockResolvedValueOnce(mockTopLevel)
      .mockResolvedValueOnce(mockSubDir);

    const files = await listFilesRecursively("/project/.next/static");

    expect(files).toEqual([
      path.join("/project/.next/static", "file1.js"),
      path.join("/project/.next/static", "subdir", "file2.css"),
    ]);
  });

  it("should return empty array for empty directory", async () => {
    (fs.readdir as Mock).mockResolvedValueOnce([]);

    const files = await listFilesRecursively("/project/.next/static");

    expect(files).toEqual([]);
  });
});
