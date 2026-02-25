<p align="center">
  <a href="https://about.codecov.io" target="_blank">
    <img src="https://about.codecov.io/wp-content/themes/codecov/assets/brand/sentry-cobranding/logos/codecov-by-sentry-logo.svg" alt="Codecov by Sentry logo" width="280" height="84">
  </a>
</p>

# Codecov NextJS (Turbopack) Plugin

A NextJS (Turbopack) plugin that provides bundle analysis support for Codecov.

> [!NOTE]
> This plugin is for Next.js projects using **Turbopack** (Next.js 15+). If you are using webpack, use
> [@codecov/nextjs-webpack-plugin](https://www.npmjs.com/package/@codecov/nextjs-webpack-plugin) instead.

> [!NOTE]
> The plugin does not support code coverage, see our [docs](https://docs.codecov.com/docs/quick-start) to set up coverage today!

## Installation

Using npm:

```bash
npm install @codecov/nextjs-turbopack-plugin --save-dev
```

Using yarn:

```bash
yarn add @codecov/nextjs-turbopack-plugin --dev
```

Using pnpm:

```bash
pnpm add @codecov/nextjs-turbopack-plugin --save-dev
```

## Quick Start

Add the plugin to your `next.config.mjs`:

```typescript
// next.config.mjs
import { codecovNextjsTurbopackPlugin } from "@codecov/nextjs-turbopack-plugin";

const nextConfig = {
  // your Next.js config
};

export default codecovNextjsTurbopackPlugin({
  enableBundleAnalysis: true,
  bundleName: "my-nextjs-turbopack-bundle",
  uploadToken: process.env.CODECOV_TOKEN,
})(nextConfig);
```

### Public Repo Upload (GitHub Actions)

For public repositories using GitHub Actions, no token is needed:

```typescript
export default codecovNextjsTurbopackPlugin({
  enableBundleAnalysis: true,
  bundleName: "my-nextjs-turbopack-bundle",
  gitService: "github",
})(nextConfig);
```

### OIDC Configuration

For GitHub Actions with OIDC authentication:

```typescript
export default codecovNextjsTurbopackPlugin({
  enableBundleAnalysis: true,
  bundleName: "my-nextjs-turbopack-bundle",
  oidc: {
    useGitHubOIDC: true,
  },
})(nextConfig);
```

## How It Works

Unlike the webpack-based plugin, this plugin analyzes the `.next/` build output **after** `next build`
completes. Since Turbopack does not support webpack-style plugin hooks, the plugin reads the build
manifests and static asset directory to collect bundle size information, then uploads the results to
Codecov.

The plugin automatically activates only during production builds (`next build`) and does not affect
development server or production server startup.

## More information

- [NextJS Config Docs](https://nextjs.org/docs/app/api-reference/next-config-js)
- [Codecov Documentation](https://docs.codecov.com/docs)
- [Codecov Feedback](https://github.com/codecov/feedback/discussions)
- [Sentry Discord](https://discord.gg/Ww9hbqr)
