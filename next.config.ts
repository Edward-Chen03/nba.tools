import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pages cache query results with unstable_cache, which persists across serverless instances.
  cacheComponents: false,
  poweredByHeader: false,
};

export default nextConfig;
