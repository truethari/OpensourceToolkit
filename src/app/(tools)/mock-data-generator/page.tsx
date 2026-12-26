import MockDataGenerator from "@/components/tools/mock-data-generator";
import { getTitle, getKeywords, getDescription, getHref } from "@/utils/SEO";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: getTitle("mock-data-generator"),
  description: getDescription("mock-data-generator"),
  keywords: getKeywords("mock-data-generator"),
  openGraph: {
    title: getTitle("mock-data-generator"),
    description: getDescription("mock-data-generator"),
    type: "website",
    url: getHref("mock-data-generator"),
    siteName: "OpensourceToolkit",
    images: [
      {
        url: "https://opensourcetoolkit.com/seo/1.png",
        width: 1200,
        height: 630,
        alt: "Mock Data Generator - Generate Fake Data for Testing",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: getTitle("mock-data-generator"),
    description: getDescription("mock-data-generator"),
    images: ["https://opensourcetoolkit.com/seo/1.png"],
  },
};

export default function MockDataGeneratorPage() {
  return <MockDataGenerator />;
}
