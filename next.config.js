/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The complete 178-photo portfolio can exhaust small CI/dev machines when
  // Next spawns multiple static-generation workers. Bound build concurrency.
  experimental: { cpus: 1 },
};

module.exports = nextConfig;
