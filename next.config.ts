import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Bibliotecas de leitura de documentos e o validador XSD (xmllint-wasm, que carrega worker/wasm por caminho) rodam apenas no servidor (Node), sem bundling.
  serverExternalPackages: ["pdf-parse", "mammoth", "xlsx", "xmllint-wasm"],
  // Na Vercel cada rota vira uma função com apenas os arquivos rastreados (nft). O validador XSD lê ./public/xsd por fs
  // e o xmllint-wasm carrega xmllint.wasm por caminho: nenhum dos dois é garantido pelo rastreamento estático.
  outputFileTracingIncludes: {
    "/api/auditar-nfe": ["./public/xsd/**/*", "./node_modules/xmllint-wasm/**/*"],
  },
  async headers() {
    return [
      {
        source: "/wasm/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
