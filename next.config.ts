import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // The server-side core (loadVault, fs) is used only in API routes (Node runtime).
  // Next build should not attempt to bundle Node built-ins for the client.
  experimental: {},
};

export default nextConfig;
