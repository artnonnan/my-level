import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "My Level",
    short_name: "My Level",
    description: "Level ของชีวิต จากทุกอย่างที่ได้เรียนรู้และได้ทำ",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0d1020",
    theme_color: "#0d1020",
    lang: "th",
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
