import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep native/WASM server deps out of the bundle.
  serverExternalPackages: ["pg", "@electric-sql/pglite"],
  webpack: (config, { isServer }) => {
    if (!isServer) {
      // @anchor-lang/core's browser build references Node built-ins it never calls in the browser.
      config.resolve.fallback = { ...config.resolve.fallback, fs: false, path: false, os: false, crypto: false };
    }
    return config;
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
