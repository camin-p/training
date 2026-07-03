import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  outputFileTracingIncludes: {
    "/api/agent/chat": [
      "./.cache/knowledge-index/index.json",
      "./prompts/**/*"
    ]
  }
};

export default nextConfig;
