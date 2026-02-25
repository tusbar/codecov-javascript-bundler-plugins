import path from "node:path";
import fs from "node:fs/promises";
import {
  getCompressedSize,
  normalizePath,
  type Asset,
} from "@codecov/bundler-plugin-core";

/**
 * Recursively collects all asset files from the .next/static/ directory, computing sizes and
 * normalized names for each file.
 *
 * Skips .map files (source maps) consistent with the webpack plugin behavior.
 *
 * @param staticDir - Absolute path to the .next/static/ directory.
 * @param distPath - Absolute path to the .next/ directory (used for relative path computation).
 * @returns Array of Asset objects.
 */
export async function collectBuildAssets(
  staticDir: string,
  distPath: string,
): Promise<Asset[]> {
  const assets: Asset[] = [];

  let filePaths: string[];
  try {
    filePaths = await listFilesRecursively(staticDir);
  } catch {
    // If static dir doesn't exist, return empty
    return assets;
  }

  await Promise.all(
    filePaths.map(async (filePath) => {
      // Skip source map files
      if (path.extname(filePath) === ".map") {
        return;
      }

      const relativeName = path
        .relative(distPath, filePath)
        .replace(/\\/g, "/");
      const fileContents = await fs.readFile(filePath);
      const size = fileContents.byteLength;
      const gzipSize = await getCompressedSize({
        fileName: relativeName,
        code: fileContents,
      });

      // Use empty format string to trigger hash regex fallback in normalizePath.
      // This replaces sequences of 8+ hex characters with "*".
      const normalized = normalizePath(relativeName, "", "turbopack");

      assets.push({
        name: relativeName,
        size,
        gzipSize,
        normalized,
      });
    }),
  );

  return assets;
}

/** Recursively lists all files in a directory, returning absolute paths. */
export async function listFilesRecursively(
  directoryPath: string,
): Promise<string[]> {
  const results: string[] = [];
  const entries = await fs.readdir(directoryPath, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(directoryPath, entry.name);
    if (entry.isDirectory()) {
      const childFiles = await listFilesRecursively(fullPath);
      results.push(...childFiles);
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }

  return results;
}
