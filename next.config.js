/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Old bookmarks should resolve before JavaScript runs.
  async redirects() {
    return [
      {
        source: "/ja/works",
        destination: "/ja/projects/botanical-portraits",
        permanent: false,
      },
    ];
  },
};

module.exports = nextConfig;
