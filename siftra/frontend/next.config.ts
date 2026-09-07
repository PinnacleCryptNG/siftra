import type { NextConfig } from "next";

const backend = process.env.SIFTRA_BACKEND_URL ?? "http://127.0.0.1:4617";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      { source: "/backend/:path*", destination: `${backend}/:path*` },
    ];
  },
};

export default nextConfig;
