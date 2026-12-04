import type { NextConfig } from "next";
import { execSync } from "child_process";
import { hostname } from "os";
import path from "path";
import packageJson from "./package.json";

// ─── Build identity (read it through lib/version.ts) ─────────────────────────
// Inlined into every bundle via `env` below. The commit comes from the host env
// (Coolify sets SOURCE_COMMIT), else from git, else "dev". Written back to
// process.env so build workers agree on one value (client and server bundles
// must carry the same build time, or anything rendering it would mismatch).
function resolveBuildSha(): string {
  const fromEnv =
    process.env.NEXT_PUBLIC_BUILD_SHA ||
    process.env.SOURCE_COMMIT ||
    process.env.COOLIFY_GIT_COMMIT_SHA ||
    process.env.GIT_COMMIT;
  if (fromEnv && fromEnv.trim()) return fromEnv.trim();
  try {
    return execSync("git rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"], timeout: 2000 }).toString().trim() || "dev";
  } catch {
    return "dev";
  }
}
const BUILD_SHA = (process.env.NEXT_PUBLIC_BUILD_SHA = resolveBuildSha());
const BUILD_TIME = (process.env.NEXT_PUBLIC_BUILD_TIME ||= new Date().toISOString());

const allowedDevOrigins = process.env.ALLOWED_DEV_ORIGINS
  ? process.env.ALLOWED_DEV_ORIGINS.split(',').map(s => s.trim())
  : [];

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-DNS-Prefetch-Control', value: 'on' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
];

const nextConfig: NextConfig = {
  ...(allowedDevOrigins.length > 0 && { allowedDevOrigins }),
  // Build identity, inlined at build time (see the top of this file)
  env: {
    NEXT_PUBLIC_APP_VERSION: packageJson.version,
    NEXT_PUBLIC_BUILD_SHA: BUILD_SHA,
    NEXT_PUBLIC_BUILD_TIME: BUILD_TIME,
  },
  turbopack: {
    root: path.resolve(__dirname),
    resolveAlias: {
      // Browser bundles get a ~2 KB fetch-based axios (see lib/axiosLite.ts);
      // server code keeps the real one.
      axios: { browser: './lib/axiosLite.ts' },
    },
  },
  compress: true,
  // ISR pages (/, /image/:id) are cached by Cloudflare too; cap how long the
  // edge may serve them stale so a deploy is picked up within the hour.
  expireTime: 3600,
  poweredByHeader: false,
  // ISR pages stay in an in-memory LRU only. On disk, every /image/:id a
  // crawler touched was written to .next/server/route-cache and never pruned:
  // ~10 GB/hour of container-layer growth.
  cacheMaxMemorySize: 128 * 1024 * 1024,
  experimental: {
    // middleware.ts runs on every route, so Next buffers each request body and
    // cuts it off at 10 MB by default. A bigger image upload then arrived
    // truncated and request.formData() failed ("Failed to parse body as
    // FormData", a 500). Uploads allow 100 MB; the rest is room for the fields.
    // Cloudflare (Free/Pro) refuses request bodies over 100 MB in front of us.
    proxyClientMaxBodySize: '105mb',
    isrFlushToDisk: false,
    // Import only the components actually used from these barrel packages,
    // instead of their whole index (smaller client bundles).
    optimizePackageImports: [
      'lucide-react',
      '@radix-ui/react-dialog',
      '@radix-ui/react-dropdown-menu',
      '@radix-ui/react-select',
      '@radix-ui/react-tabs',
      '@radix-ui/react-scroll-area',
      '@radix-ui/react-avatar',
      '@radix-ui/react-toggle-group',
    ],
  },
  reactStrictMode: true,
  async headers() {
    return [
      // Apply hardened security headers site-wide
      { source: '/:path*', headers: securityHeaders },
      // Long-lived immutable caching for Next static assets
      {
        source: '/_next/static/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ];
  },
  images: {
    // Thumbnails are pre-generated & CDN-cached. WebP only: the optimizer now
    // resizes full-size posts on the image page, and AVIF encodes several times
    // slower – that would show up as first-view latency.
    formats: ['image/webp'],
    qualities: [75],
    minimumCacheTTL: 31536000,
    // Tuned to the grid layout breakpoints: 50vw mobile, 33vw tablet, 25vw desktop, 20vw 2xl
    deviceSizes: [640, 750, 828, 1080, 1200, 1536, 1920],
    imageSizes: [128, 256, 320, 400],
    dangerouslyAllowSVG: true,
    contentDispositionType: 'inline' as const,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.r2.cloudflarestorage.com',
      },
      {
        protocol: 'https',
        hostname: 'r2.serika.dev',
      },
      {
        protocol: 'https',
        hostname: 'cdn.serika.art',
      },
      {
        protocol: 'https',
        hostname: 'serika.art',
      },
      {
        protocol: 'https',
        hostname: 'r2.serika.art',
      },
      {
        protocol: 'https',
        hostname: 'accounts.serika.dev',
      },
      {
        protocol: 'https',
        hostname: 'api.serika.dev',
      },
      {
        protocol: 'https',
        hostname: 'beta-api.serika.dev',
      },
      {
        protocol: 'https',
        hostname: 'via.placeholder.com',
      },
      // Serika Ads creatives
      {
        protocol: 'https',
        hostname: 'serika-ads.s3.eu-central-003.backblazeb2.com',
      },
      {
        protocol: 'https',
        hostname: 'cdn.serika.dev',
      },
    ],
  },
};

export default nextConfig;
