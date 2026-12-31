import type { NextConfig } from 'next';

/** Muster now runs on Zetheta's own Google Cloud server (see deploy/README.md).
 *  The old Vercel deployment only forwards people there, so no data is read or written on Vercel. */
const MOVED_TO = 'https://muster.zetheta.online';

const nextConfig: NextConfig = {
  serverExternalPackages: ['pg', 'web-push', 'nodemailer'],
  experimental: { serverActions: { bodySizeLimit: '8mb' } },
  async redirects() {
    return process.env.VERCEL ? [{ source: '/:path*', destination: `${MOVED_TO}/:path*`, permanent: false }] : [];
  },
};

export default nextConfig;
