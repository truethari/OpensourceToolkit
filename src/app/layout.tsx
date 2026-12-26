import "./globals.css";

import React from "react";
import { Fira_Sans } from "next/font/google";
import { GoogleAnalytics } from "@next/third-parties/google";

import MainLayout from "@/components/wrappers/Main";
import ServiceWorkerRegistrar from "@/components/general/ServiceWorkerRegistrar";
import QueryProvider from "@/providers/QueryProvider";
import DataProvider from "@/providers/DataProvider";
import { NavigationProvider } from "@/providers/NavigationProvider";

import type { Metadata, Viewport } from "next";

const firaSans = Fira_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://opensourcetoolkit.com"),
  // "./" resolves against the current route, so every page gets a
  // self-referencing canonical unless it sets its own.
  alternates: { canonical: "./" },
  title: "OpenSource Toolkit",
  description:
    "Open source collection of useful daily utilities. Built by the community for developers and users. Contribute your own tools and components.",
  keywords:
    "opensource, toolkit, utilities, tools, components, developers, community",
  openGraph: {
    title: "OpenSource Toolkit",
    description:
      "Open source collection of useful daily utilities. Built by the community for developers and users. Contribute your own tools and components.",
    type: "website",
    url: "https://opensourcetoolkit.com",
    siteName: "OpenSourceToolkit",
    images: [
      {
        url: "https://opensourcetoolkit.com/seo/1.png",
        width: 1200,
        height: 630,
        alt: "OpenSource Toolkit - Your go-to source for open-source tools.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "OpenSource Toolkit",
    description:
      "Open source collection of useful daily utilities. Built by the community for developers and users.",
    images: ["https://opensourcetoolkit.com/seo/1.png"],
  },
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon.ico",
    apple: "/icons/apple-touch-icon.png",
  },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "OS Toolkit",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#1d4ed8",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <GoogleAnalytics gaId="G-6Q3EJCYDZ6" />

      <body className={`${firaSans.className} dark antialiased`}>
        <QueryProvider>
          <DataProvider>
            <NavigationProvider>
              <MainLayout>{children}</MainLayout>
            </NavigationProvider>
          </DataProvider>
          <ServiceWorkerRegistrar />
        </QueryProvider>
      </body>
    </html>
  );
}
