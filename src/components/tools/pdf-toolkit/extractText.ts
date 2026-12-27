import { loadPdfJs } from "@/components/tools/pdf-signature/pdfjs";

/** Text of each page, in order. Scanned pages come back empty. */
export async function extractPdfText(input: ArrayBuffer): Promise<string[]> {
  const pdfjs = await loadPdfJs();
  const task = pdfjs.getDocument({ data: new Uint8Array(input) });
  try {
    const doc = await task.promise;
    const pages: string[] = [];
    for (let number = 1; number <= doc.numPages; number++) {
      const page = await doc.getPage(number);
      const { items } = await page.getTextContent();
      let text = "";
      for (const item of items) {
        if ("str" in item) text += item.str + (item.hasEOL ? "\n" : "");
      }
      pages.push(text.trim());
    }
    return pages;
  } finally {
    await task.destroy();
  }
}
