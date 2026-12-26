import type { MetadataRoute } from "next";

/** Lets patients add the site to their home screen; opens straight on booking-friendly pages. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Royal Medics Clinic",
    short_name: "Royal Medics",
    description: "Book a doctor's appointment at Royal Medics, Dublin.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#17335b",
    lang: "en-IE",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Book an appointment", url: "/book" },
      { name: "Prices", url: "/prices" },
      { name: "Contact", url: "/contact" },
    ],
  };
}
