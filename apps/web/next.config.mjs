/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Workspace packages (`shared`, `contracts`) expose TypeScript sources with
  // NodeNext `.js` specifiers. Webpack needs the `.js → .ts` alias; Turbopack
  // does not rewrite them, so the web build uses webpack (`--webpack`).
  transpilePackages: ["shared", "contracts"],
  webpack: (config) => {
    config.resolve.extensionAlias = {
      ...(config.resolve.extensionAlias ?? {}),
      ".js": [".ts", ".tsx", ".js"],
    };
    return config;
  },
};

export default nextConfig;
