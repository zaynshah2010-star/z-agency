import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Hide the Next.js "N" developer button that appears while running `npm run dev`.
  devIndicators: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The feedback page may use the microphone, for optional voice notes. Later rules override earlier ones.
      { source: "/feedback/:path*", headers: [{ key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" }] },
      // Everything except the embeddable chat must not be framed by other sites.
      { source: "/", headers: [{ key: "X-Frame-Options", value: "DENY" }] },
      { source: "/:path((?!embed/).*)", headers: [{ key: "X-Frame-Options", value: "DENY" }] },
      // Public brand images (used on the Whop product pages) can be loaded from anywhere.
      { source: "/brand/:file*", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] },
    ];
  },
};

export default nextConfig;
