import type { NextConfig } from "next";

// Every page reads live house data, so request-time rendering is used throughout.
const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
};

export default nextConfig;
