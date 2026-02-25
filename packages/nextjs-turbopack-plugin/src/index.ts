import {
  normalizeOptions,
  type Options,
  handleErrors,
  red,
  createSentryInstance,
  safeFlushTelemetry,
} from "@codecov/bundler-plugin-core";
import { type NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { runTurbopackBundleAnalysis } from "./nextjs-turbopack-bundle-analysis/nextJSTurbopackBundleAnalysisPlugin.ts";

// @ts-expect-error this value is being replaced by rollup
const PLUGIN_NAME = __PACKAGE_NAME__ as string;
// @ts-expect-error this value is being replaced by rollup
const PLUGIN_VERSION = __PACKAGE_VERSION__ as string;

/**
 * Codecov NextJS Turbopack plugin for bundle analysis.
 *
 * This plugin analyzes the `.next/` build output after `next build` completes, since Turbopack does
 * not support webpack-style plugin hooks.
 *
 * @example
 * ```typescript
 * // next.config.mjs
 * import { codecovNextjsTurbopackPlugin } from "@codecov/nextjs-turbopack-plugin";
 *
 * const nextConfig = {
 *   // your Next.js config
 * };
 *
 * export default codecovNextjsTurbopackPlugin({
 *   enableBundleAnalysis: true,
 *   bundleName: "my-app-turbopack",
 *   uploadToken: process.env.CODECOV_TOKEN,
 * })(nextConfig);
 * ```
 *
 * @see {@link @codecov/bundler-plugin-core!Options | Options} for list of options.
 */
export const codecovNextjsTurbopackPlugin = (userOptions: Options) => {
  return (nextConfig: NextConfig) => {
    return (phase: string) => {
      const resolvedConfig = nextConfig;

      // Only operate during production builds
      if (phase !== PHASE_PRODUCTION_BUILD) {
        return resolvedConfig;
      }

      // Validate and normalize options
      const normalizedOptions = normalizeOptions(userOptions);
      if (!normalizedOptions.success) {
        const { shouldExit } = handleErrors(normalizedOptions);
        if (shouldExit) {
          process.exit(1);
        }
        return resolvedConfig;
      }

      const options = normalizedOptions.options;

      if (!options.enableBundleAnalysis) {
        return resolvedConfig;
      }

      // Set up telemetry
      const sentryConfig = createSentryInstance({
        telemetry: options.telemetry,
        isDryRun: options.dryRun,
        pluginName: PLUGIN_NAME,
        pluginVersion: PLUGIN_VERSION,
        options,
        bundler: "turbopack",
        metaFramework: "nextjs",
      });

      // Determine the output directory
      const distDir =
        typeof resolvedConfig?.distDir === "string"
          ? resolvedConfig.distDir
          : ".next";

      // Intercept process.exit to run analysis before exiting.
      // Next.js calls process.exit() after `next build`, which skips
      // the "beforeExit" event entirely, so we override process.exit
      // to run our async analysis first.
      const originalExit = process.exit.bind(process);
      let analysisRan = false;

      // @ts-expect-error - overriding process.exit to intercept the call
      process.exit = (code?: number) => {
        if (analysisRan) {
          originalExit(code);
          return;
        }
        analysisRan = true;

        void (async () => {
          try {
            await runTurbopackBundleAnalysis({
              options,
              distDir,
              pluginName: PLUGIN_NAME,
              pluginVersion: PLUGIN_VERSION,
              sentryConfig,
            });
          } catch (error) {
            red(`Codecov turbopack bundle analysis failed: ${error}`);
          }

          if (sentryConfig.sentryClient) {
            await safeFlushTelemetry(sentryConfig.sentryClient);
          }

          originalExit(code);
        })();
      };

      return resolvedConfig;
    };
  };
};
