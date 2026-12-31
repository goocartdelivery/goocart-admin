import type { NextConfig } from "next";

// STATIC_EXPORT=1 is used for the S3 deploy (and the EC2 nginx that serves
// those same files). Local `next dev` keeps the /api proxy route; static
// export cannot include route handlers.
const staticExport = process.env.STATIC_EXPORT === "1";
const buildDirectory = process.env.NEXT_DIST_DIR?.trim() || ".next";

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
  // CI and Windows QA can use an isolated directory when another Next
  // process still owns files in the default .next directory.
  distDir: buildDirectory,
  // Static hosting keeps directory-style URLs, but API POSTs in local
  // development must not be redirected from /api/... to /api/.../ because
  // that can cause the browser to resend the request body incorrectly.
  trailingSlash: process.env.NODE_ENV === "development" ? false : true,
};

export default nextConfig;
