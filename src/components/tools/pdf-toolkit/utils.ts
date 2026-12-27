/** Turns "1-3,5" into zero-based page indices, ignoring anything out of range. */
export function parsePageRanges(input: string, totalPages: number): number[] {
  const pages: number[] = [];
  for (const part of input.split(",")) {
    const match = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(part);
    if (!match) continue;
    const start = Math.max(1, Number(match[1]));
    const end = Math.min(totalPages, Number(match[2] ?? match[1]));
    for (let page = start; page <= end; page++) pages.push(page - 1);
  }
  return pages;
}

/** Splits a document into page groups, starting a new group at each listed page. */
export function splitAtPages(input: string, totalPages: number): number[][] {
  const starts = new Set([0]);
  for (const page of parsePageRanges(input, totalPages)) starts.add(page);
  const sorted = [...starts].sort((a, b) => a - b);
  return sorted.map((start, index) => {
    const end = sorted[index + 1] ?? totalPages;
    return Array.from({ length: end - start }, (_, offset) => start + offset);
  });
}

export type WatermarkPosition =
  | "center"
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

/** Baseline origin that keeps rotated text centred, or fully inside a corner. */
export function getWatermarkOrigin(
  page: { width: number; height: number },
  text: { width: number; height: number },
  rotation: number,
  position: WatermarkPosition,
  margin = 30,
): { x: number; y: number } {
  const angle = (rotation * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const halfWidth = text.width / 2;
  const halfHeight = text.height / 2;
  const insetX =
    margin + Math.abs(halfWidth * cos) + Math.abs(halfHeight * sin);
  const insetY =
    margin + Math.abs(halfWidth * sin) + Math.abs(halfHeight * cos);

  let centerX = page.width / 2;
  let centerY = page.height / 2;
  if (position !== "center") {
    centerX = position.endsWith("left") ? insetX : page.width - insetX;
    centerY = position.startsWith("bottom") ? insetY : page.height - insetY;
  }

  return {
    x: centerX - (halfWidth * cos - halfHeight * sin),
    y: centerY - (halfWidth * sin + halfHeight * cos),
  };
}
