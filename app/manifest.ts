import type { MetadataRoute } from "next";

// Lets the app be added to a phone's home screen and open full-screen, like a native app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "High Point Genetics",
    short_name: "HPG",
    description: "Bulls, customers and sale day for High Point Genetics",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
