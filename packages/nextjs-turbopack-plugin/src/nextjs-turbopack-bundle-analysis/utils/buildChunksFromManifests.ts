import { type Chunk } from "@codecov/bundler-plugin-core";
import {
  type BuildManifest,
  type AppBuildManifest,
} from "../nextJSTurbopackBundleAnalysisPlugin.ts";

/**
 * Builds Chunk[] from the Next.js build manifests.
 *
 * Each unique JS file referenced in the manifests becomes a chunk. The manifests map route names to
 * arrays of JS file paths.
 *
 * @param buildManifest - The Pages Router build manifest.
 * @param appBuildManifest - The App Router build manifest (optional).
 * @returns Array of Chunk objects.
 */
export function buildChunksFromManifests(
  buildManifest: BuildManifest,
  appBuildManifest: AppBuildManifest | null,
): Chunk[] {
  // Map from file path -> set of route/page names that reference it
  const fileToNames = new Map<string, Set<string>>();

  // Set of files that are entry points (rootMainFiles, polyfillFiles)
  const entryFiles = new Set<string>();

  // Collect rootMainFiles as entry chunks
  if (buildManifest.rootMainFiles) {
    for (const file of buildManifest.rootMainFiles) {
      entryFiles.add(file);
      addFileMapping(fileToNames, file, "__rootMainFiles");
    }
  }

  // Collect polyfillFiles as entry chunks
  if (buildManifest.polyfillFiles) {
    for (const file of buildManifest.polyfillFiles) {
      entryFiles.add(file);
      addFileMapping(fileToNames, file, "__polyfillFiles");
    }
  }

  // Collect Pages Router page chunks
  for (const [pageName, files] of Object.entries(buildManifest.pages)) {
    for (const file of files) {
      addFileMapping(fileToNames, file, pageName);
    }
  }

  // Collect App Router page chunks (if present)
  if (appBuildManifest) {
    for (const [pageName, files] of Object.entries(appBuildManifest.pages)) {
      for (const file of files) {
        addFileMapping(fileToNames, file, pageName);
      }
    }
  }

  // Build the Chunk array from the collected mappings
  const chunks: Chunk[] = [];
  let index = 0;

  for (const [filePath, names] of fileToNames) {
    // Derive the chunk ID from the filename (strip extension)
    const id = filePath.replace(/\.[^.]+$/, "");
    const uniqueId = `${index}-${id}`;

    chunks.push({
      id,
      uniqueId,
      entry: entryFiles.has(filePath),
      initial: true, // All manifest-referenced chunks are initial
      files: [filePath],
      names: Array.from(names),
      dynamicImports: [], // Not available from manifests
    });

    index++;
  }

  return chunks;
}

/** Helper to add a file->name mapping to the map. */
function addFileMapping(
  map: Map<string, Set<string>>,
  file: string,
  name: string,
): void {
  let names = map.get(file);
  if (!names) {
    names = new Set<string>();
    map.set(file, names);
  }
  names.add(name);
}
