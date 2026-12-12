import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Keep pages you just visited in memory for a while, so going back is instant.
    staleTimes: { dynamic: 60, static: 300 },
  },
};

export default nextConfig;
