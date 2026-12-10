import type { NextConfig } from "next";

// STATIC_EXPORT=1 is used for the S3 deploy (and the EC2 nginx that serves
// those same files). Local `next dev` keeps the /api proxy route; static
// export cannot include route handlers.
const staticExport = process.env.STATIC_EXPORT === "1";

const nextConfig: NextConfig = {
  ...(staticExport
    ? {
        output: "export" as const,
        // The admin app is served from the root of its dedicated hostname.
        // Keep static assets rooted at / so admin.example.com/ works.
      }
    : {}),
  // next/image optimizer is unavailable on S3 static hosting.
  images: { unoptimized: true },
  trailingSlash: true,
};

export default nextConfig;
