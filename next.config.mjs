/** @type {import("next").NextConfig} */
const nextConfig = {
    basePath: "/min-cv",
    output: "standalone",
    serverExternalPackages: ["pdfmake"],
    webpack: (config, options) => {
        config.resolve.fallback = { ...config.resolve.fallback, fs: false };
        config.module.rules.push(
            { enforce: "post", test: /fontkit[/\\]index.js$/, loader: "transform-loader", options: { brfs: {} } },
            {
                enforce: "post",
                test: /linebreak[/\\]src[/\\]linebreaker.js/,
                loader: "transform-loader",
                options: { brfs: {} },
            },
        );
        return config;
    },
};

export default nextConfig;
