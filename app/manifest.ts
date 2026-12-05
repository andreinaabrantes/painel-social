import type { MetadataRoute } from "next";

// Permite instalar o painel na tela inicial do celular como um app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Painel social",
    short_name: "Painel",
    description: "Desempenho dos perfis e posts em um só lugar",
    start_url: "/",
    display: "standalone",
    background_color: "#0a0a0a",
    theme_color: "#059669",
    lang: "pt-BR",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
