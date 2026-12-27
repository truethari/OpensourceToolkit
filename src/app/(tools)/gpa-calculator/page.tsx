import GpaCalculator from "@/components/tools/gpa-calculator";
import { getTitle, getKeywords, getDescription, getHref } from "@/utils/SEO";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: getTitle("gpa-calculator"),
  description: getDescription("gpa-calculator"),
  keywords: getKeywords("gpa-calculator"),
  openGraph: {
    title: getTitle("gpa-calculator"),
    description: getDescription("gpa-calculator"),
    type: "website",
    url: getHref("gpa-calculator"),
    siteName: "OpensourceToolkit",
    images: [
      {
        url: "https://opensourcetoolkit.com/seo/1.png",
        width: 1200,
        height: 630,
        alt: "GPA Calculator - Semester and Cumulative GPA",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: getTitle("gpa-calculator"),
    description: getDescription("gpa-calculator"),
    images: ["https://opensourcetoolkit.com/seo/1.png"],
  },
};

export default function Page() {
  return <GpaCalculator />;
}
