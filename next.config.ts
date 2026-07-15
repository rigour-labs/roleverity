import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  experimental: {
    turbopackFileSystemCacheForDev: true,
  },
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
