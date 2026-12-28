import { fileURLToPath } from "node:url";
import path from "node:path";
import { config } from "dotenv";

const root = fileURLToPath(new URL("../..", import.meta.url));
config({ path: path.join(root, ".env"), quiet: true });
const backend = new URL(
  process.env.BACKEND_INTERNAL_URL ?? "http://127.0.0.1:4000",
);
if (
  !["127.0.0.1", "[::1]", "localhost"].includes(backend.hostname) ||
  backend.protocol !== "http:"
) {
  throw new Error(
    "BACKEND_INTERNAL_URL must use HTTP on the loopback interface.",
  );
}

const nextConfig = {
  distDir: process.env.NIX_E2E === "1" ? ".next-e2e" : ".next",
  typescript: {
    tsconfigPath:
      process.env.NIX_E2E === "1" ? "tsconfig.e2e.json" : "tsconfig.json",
  },
  devIndicators: false,
  experimental: { cpus: 2 },
  poweredByHeader: false,
  logging: {
    incomingRequests: {
      ignore: [/\/api\/integrations\/threads\/(callback|deletion-status)/],
    },
  },
  turbopack: { root },
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${backend.origin}/api/:path*` },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};
export default nextConfig;
