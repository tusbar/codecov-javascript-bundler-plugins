import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs/promises";
import {
  type NormalizedOptions,
  type SentryClient,
  type SentryScope,
  Output,
  red,
  green,
  cyan,
  safeFlushTelemetry,
} from "@codecov/bundler-plugin-core";
import { collectBuildAssets } from "./utils/collectBuildAssets.ts";
import { buildChunksFromManifests } from "./utils/buildChunksFromManifests.ts";

const require = createRequire(import.meta.url);

interface SentryConfig {
  sentryClient: SentryClient;
  sentryScope: SentryScope;
}

interface RunTurbopackBundleAnalysisArgs {
  options: NormalizedOptions;
  distDir: string;
  pluginName: string;
  pluginVersion: string;
  sentryConfig: SentryConfig;
}

/**
 * Runs the Turbopack bundle analysis by reading the Next.js build output.
 *
 * This function:
 * 1. Validates that a build occurred (BUILD_ID exists).
 * 2. Reads build-manifest.json and optionally app-build-manifest.json.
 * 3. Scans .next/static/ for asset files.
 * 4. Computes sizes and constructs the Output payload.
 * 5. Uploads (or writes dry-run) the stats.
 */
export async function runTurbopackBundleAnalysis({
  options,
  distDir,
  pluginName,
  pluginVersion,
  sentryConfig,
}: RunTurbopackBundleAnalysisArgs): Promise<void> {
  const distPath = path.resolve(distDir);

  // 1. Validate BUILD_ID exists (confirms successful build)
  const buildIdPath = path.join(distPath, "BUILD_ID");
  try {
    await fs.access(buildIdPath);
  } catch {
    red(
      `Codecov turbopack plugin: BUILD_ID not found at ${buildIdPath}. ` +
        `Ensure 'next build' completed successfully.`,
    );
    return;
  }

  // 2. Send telemetry start notification
  if (options.telemetry) {
    cyan(
      "Sending telemetry data on issues and performance to Codecov. " +
        "To disable telemetry, set `options.telemetry` to `false`.",
    );
    await safeFlushTelemetry(sentryConfig.sentryClient);
  }

  // 3. Initialize the Output object
  const output = new Output(
    options,
    { metaFramework: "turbopack" },
    sentryConfig,
  );
  output.start();
  output.setPlugin(pluginName, pluginVersion);

  // 4. Read build manifests
  const buildManifestPath = path.join(distPath, "build-manifest.json");
  let buildManifest: BuildManifest | null = null;
  try {
    const raw = await fs.readFile(buildManifestPath, "utf-8");
    buildManifest = JSON.parse(raw) as BuildManifest;
  } catch {
    red(
      `Codecov turbopack plugin: Could not read build-manifest.json at ${buildManifestPath}.`,
    );
    return;
  }

  const appBuildManifestPath = path.join(distPath, "app-build-manifest.json");
  let appBuildManifest: AppBuildManifest | null = null;
  try {
    const raw = await fs.readFile(appBuildManifestPath, "utf-8");
    appBuildManifest = JSON.parse(raw) as AppBuildManifest;
  } catch {
    // app-build-manifest.json is optional (only exists with App Router)
  }

  // 5. Determine the Next.js version for bundler info
  let nextVersion = "unknown";
  try {
    const nextPkgPath = require.resolve("next/package.json");
    const nextPkg = JSON.parse(await fs.readFile(nextPkgPath, "utf-8")) as {
      version: string;
    };
    nextVersion = nextPkg.version;
  } catch {
    // Fallback - next package.json not resolvable
  }

  output.bundler = {
    name: "turbopack",
    version: nextVersion,
  };

  // 6. Collect assets from .next/static/
  const staticDir = path.join(distPath, "static");
  output.assets = await collectBuildAssets(staticDir, distPath);

  // 7. Build chunks from manifests
  output.chunks = buildChunksFromManifests(buildManifest, appBuildManifest);

  // 8. Modules are not available from Turbopack output
  output.modules = [];

  // 9. Finalize output
  output.outputPath = distPath;
  output.end();

  // 10. Write stats (dry run) or upload
  if (options.dryRun) {
    const statsPath = path.join(distPath, `${output.bundleName}-stats.json`);
    await fs.writeFile(statsPath, output.bundleStatsToJson(), "utf-8");
    green(`Codecov turbopack plugin: Dry run stats written to ${statsPath}`);
  } else {
    await output.write();
  }
}

// ---- Manifest type definitions ----

/** Structure of .next/build-manifest.json. */
export interface BuildManifest {
  polyfillFiles?: string[];
  devFiles?: string[];
  ampDevFiles?: string[];
  lowPriorityFiles?: string[];
  rootMainFiles?: string[];
  rootMainFilesTree?: Record<string, string[]>;
  pages: Record<string, string[]>;
  ampFirstPages?: string[];
}

/** Structure of .next/app-build-manifest.json. */
export interface AppBuildManifest {
  pages: Record<string, string[]>;
}
