import "./globals.css";
import { siteConfig } from "./site-config";
import type { Metadata } from "next";
import GlobalHeader from "./GlobalHeader";
import SiteDocument from "./SiteDocument";
import SiteAnalytics from "./SiteAnalytics";
export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.siteUrl),
  other: { google: "notranslate" },
  icons: { icon: "/botanical.jpg" },
  title: "Masumi Shiohara | Cultivated Fruit Works",
  description:
    "Masumi Shiohara is a Japanese fruit grower, breeder, and artist creating photographic works from cultivated fruit, orchard time, selection, and intervention.",
  keywords: [
    "Masumi Shiohara",
    "Masumi Shiohara artist",
    "Japanese fruit grower artist",
    "cultivated fruit works",
    "fruit photography",
    "botanical photography",
    "pomology",
    "orchard art",
    "contemporary photography",
  ],
  authors: [{ name: "Masumi Shiohara" }],
  creator: "Masumi Shiohara",
  publisher: "Masumi Shiohara",
  openGraph: {
    title: "Masumi Shiohara | Cultivated Fruit Works",
    description:
      "Photographic works formed through cultivation, breeding, orchard time, and fruit.",
    type: "website",
    siteName: "Masumi Shiohara",
    images: [
      {
        url: "/botanical.jpg",
        width: 1200,
        height: 630,
        alt: "Cultivated fruit work by Masumi Shiohara",
      },
    ],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SiteDocument>
      <GlobalHeader />

      {children}
      {process.env.VERCEL === "1" ? <SiteAnalytics /> : null}
    </SiteDocument>
  );
}
