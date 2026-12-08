import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/lib/AuthContext";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ChristmasSnow from "@/components/ChristmasSnow";
import { cn } from "@/lib/utils";
import AdScript from "@/components/AdScript";
import SerikaPlaceBanner from "@/components/SerikaPlaceBanner";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: {
    default: "Serika.art - Modern Art Image Board & Serika Booru | 4M+ Artworks",
    template: "%s | Serika.art",
  },
  description: "Serika.art (Serika Booru) is a high-performance image board for artists and art enthusiasts. Discover over 4 million anime artworks, illustrations, and digital art with advanced tagging, ratings, and community features.",
  keywords: [
    "serika booru", "serika art", "image board", "art sharing", "booru", "anime art", "community", "tags", "artwork",
    "illustration", "digital art", "fan art", "artists", "characters", "anime", "manga",
    "wallpapers", "art gallery", "image gallery", "art community", "gelbooru alternative",
    "danbooru clone", "safebooru", "konachan", "yande.re alternative"
  ],
  authors: [{ name: "Serika", url: "https://serika.art" }],
  creator: "Serika",
  publisher: "Serika Booru",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  metadataBase: new URL("https://serika.art"),
  // No site-wide canonical: every page that lacks its own would inherit this
  // one and tell Google it is a duplicate of the home page. Pages set their own
  // (the home page in app/page.tsx).
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://serika.art",
    title: "Serika.art - Modern Art Image Board | 4M+ Artworks",
    description: "Discover and share over 4 million artworks. A modern, clean image board with powerful tagging, ratings, and community features.",
    siteName: "Serika.art",
    images: [
      {
        url: "https://serika.art/og-image",
        width: 1200,
        height: 630,
        alt: "Serika.art - Modern Art Image Board",
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: "@serika_art",
    creator: "@serika_art",
    title: "Serika.art - Modern Art Image Board",
    description: "Discover and share over 4 million artworks",
    images: {
      url: "https://serika.art/og-image",
      alt: "Serika.art - Modern Art Image Board",
    },
  },
  robots: {
    index: true,
    follow: true,
    nocache: false,
    googleBot: {
      index: true,
      follow: true,
      noimageindex: false,
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1,
    },
  },
  verification: {
    // Add your verification codes when you have them
    // google: "your-google-verification-code",
    // yandex: "your-yandex-verification-code",
    // bing: "your-bing-verification-code",
  },
  category: "art",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Serika.art",
  },
  other: {
    "theme-color": "#09090b",
    "color-scheme": "dark",
    "msapplication-TileColor": "#09090b",
    "apple-mobile-web-app-capable": "yes",
    "apple-mobile-web-app-status-bar-style": "black-translucent",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#09090b" />
        {/* Thumbnails and full images come from the CDN – open that connection early */}
        <link rel="preconnect" href="https://cdn.serika.art" />
        <link rel="dns-prefetch" href="https://cdn.serika.art" />
      </head>
      <body className={cn("min-h-screen bg-background font-sans antialiased flex flex-col", inter.className)}>
        <ChristmasSnow />
        <SerikaPlaceBanner />
        <AuthProvider>
          {/* ExoClick: after first interaction or a few idle seconds, so ads never delay
              content. Inside AuthProvider: Serika+ accounts never load it. */}
          <AdScript />
          <Navbar />
          <main className="flex-1">
            {children}
          </main>
          <Footer />
        </AuthProvider>
        {/* Native script so Better Stack can read data-id from document.currentScript.
            next/script loads it in a callback, where currentScript is null and the bar never appears.
            The bar is fixed to the bottom. Their placeholder would also push the page down from the top. */}
        <style>{`
          .betteruptime-announcement {
            top: auto !important;
            bottom: 0 !important;
            height: auto !important;
          }
          .betteruptime-announcement__placeholder {
            display: none !important;
          }
          html.dark .betteruptime-announcement {
            --betteruptime-announcement-bg: #0c0c0e !important;
            --betteruptime-announcement-color: #fafafa !important;
            border-top: 1px solid #27272a;
          }
          html:not(.dark) .betteruptime-announcement {
            --betteruptime-announcement-bg: #ffffff !important;
            --betteruptime-announcement-color: #09090b !important;
            border-top: 1px solid #e4e4e7;
          }
        `}</style>
        <script
          src="https://incidents.betterstack.com/widgets/announcement.js"
          data-id="228162"
          async
        />
      </body>
    </html>
  );
}
