import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    // Next.js rewrote AGENTS.md and removed this project's instructions when
    // feedback generation ran. Keep the managed Next.js rules, but opt out of
    // feedback instructions so project documentation survives `next dev`.
    agentFeedback: false,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
