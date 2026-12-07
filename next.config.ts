import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["msedge-tts"],
  outputFileTracingIncludes: {
    "/api/library-catalog/**": [
      "./public/library-seed.json",
      "./public/musicxml/library/**",
      "./public/songs/**",
    ],
  },
  outputFileTracingExcludes: {
    "/api/convert": ["./public/**", "./.git/**"],
  },
};

export default nextConfig;
