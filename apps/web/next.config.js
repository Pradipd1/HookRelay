/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@hookrelay/shared', '@hookrelay/db'],
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      '@': require('path').resolve(__dirname, 'src'),
      '@hookrelay/shared': require('path').resolve(__dirname, '../../packages/shared/src'),
      '@hookrelay/db': require('path').resolve(__dirname, '../../packages/db/src'),
    };
    return config;
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'}/api/:path*`,
      },
      {
        source: '/in/:path*',
        destination: `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'}/in/:path*`,
      },
    ];
  },
};

module.exports = nextConfig;