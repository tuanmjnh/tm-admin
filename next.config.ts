import fs from "node:fs";
import type { NextConfig } from "next";

const pkg = JSON.parse(
  fs.readFileSync(new URL("./package.json", import.meta.url), "utf8"),
) as { version?: string; license?: string };

const customDistDir = process.env.NEXT_DIST_DIR?.trim();

const nextConfig: NextConfig = {
  ...(customDistDir ? { distDir: customDistDir } : {}),
  reactStrictMode: true,
  compress: true,
  poweredByHeader: false,
  devIndicators: false,
  allowedDevOrigins: [
    "**.run.app",
    "**.aistudio.google.com",
    "**.googleusercontent.com",
    "**.google.com",
  ],
  env: {
    NEXT_PUBLIC_APP_VERSION: pkg.version ?? "0.1.0",
    NEXT_PUBLIC_APP_LICENSE: pkg.license ?? "Apache-2.0",
    NEXT_PUBLIC_APP_YEAR: String(new Date().getFullYear()),
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  turbopack: {},
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "@dnd-kit/core",
      "@dnd-kit/sortable",
      "motion",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-popover",
      "@radix-ui/react-select",
      "@radix-ui/react-switch",
      "@radix-ui/react-tabs",
      "@radix-ui/react-tooltip",
    ],
  },
  outputFileTracingIncludes: {
    "/privacy": ["./content/legal/**/*"],
    "/privacy-policy": ["./content/legal/**/*"],
    "/terms": ["./content/legal/**/*"],
    "/terms-of-service": ["./content/legal/**/*"],
  },
  // Responsive image optimization (AVIF/WebP + allowed responsive widths)
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 2592000,
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048],
    imageSizes: [32, 64, 96, 128, 256, 384],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "picsum.photos",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "images.pexels.com",
        port: "",
        pathname: "/**",
      },
    ],
  },
  async headers() {
    const isProd = process.env.NODE_ENV === "production";
    const extraFrameAncestors = (process.env.TM_FRAME_ANCESTORS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter((s) => /^https?:\/\/[^\s;]+$/.test(s))
      .join(" ");
    const frameAncestors = [
      "'self'",
      "https://*.google.com",
      "https://*.googleusercontent.com",
      "https://*.aistudio.google.com",
      "https://*.run.app",
      extraFrameAncestors,
    ]
      .filter(Boolean)
      .join(" ");

    const cspDirectives = [
      "default-src 'self'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
      isProd
        ? "script-src 'self' 'unsafe-inline'"
        : "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' data: blob: https:",
      "media-src 'self' blob: https:",
      "connect-src 'self' blob: https: wss:",
      "worker-src 'self' blob:",
      "frame-src 'self' https://www.google.com https://maps.google.com",
      `frame-ancestors ${frameAncestors}`,
    ].join("; ");

    const securityHeaders = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      {
        key: "Permissions-Policy",
        value: "camera=(self), microphone=(), geolocation=()",
      },
      {
        key: "Content-Security-Policy",
        value: cspDirectives,
      },
      ...(isProd
        ? [
            {
              key: "Strict-Transport-Security",
              value: "max-age=31536000; includeSubDomains",
            },
          ]
        : []),
    ];

    return [
      {
        source: "/assets/models/:path*.glb",
        headers: [
          { key: "Content-Type", value: "model/gltf-binary" },
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Cross-Origin-Resource-Policy", value: "cross-origin" },
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
        ],
      },
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
  webpack: (config, { dev }) => {
    // HMR is disabled in AI Studio via DISABLE_HMR env var.
    // Do not modify—file watching is disabled to prevent flickering during agent edits.
    if (dev && process.env.DISABLE_HMR === "true") {
      config.watchOptions = {
        ignored: /.*/,
      };
    }
    return config;
  },
};

export default nextConfig;
