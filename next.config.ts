import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Keep pages you just visited in memory for a while, so going back is instant.
    staleTimes: { dynamic: 60, static: 300 },
    // Bank statement CSVs can be a few MB.
    serverActions: { bodySizeLimit: "5mb" },
  },
};

export default nextConfig;
