import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  type PDFContext,
  type PDFObject,
} from "pdf-lib";

export interface OptimizationOptions {
  /** JPEG quality, 10-100. */
  imageQuality: number;
  /** Longest side in pixels; 0 keeps the original dimensions. */
  maxImageSize: number;
  compressImages: boolean;
  removeImages: boolean;
  removeMetadata: boolean;
  removeAnnotations: boolean;
}

export interface OptimizationResult {
  bytes: Uint8Array;
  imagesFound: number;
  imagesCompressed: number;
  imagesRemoved: number;
}

type ImageSource =
  | { kind: "jpeg"; bytes: Uint8Array }
  | {
      kind: "pixels";
      pixels: Uint8ClampedArray;
      width: number;
      height: number;
    };

const name = PDFName.of;

function getFilters(dict: PDFDict): PDFName[] {
  const filter = dict.lookup(name("Filter"));
  if (filter instanceof PDFName) return [filter];
  if (filter instanceof PDFArray) {
    return filter
      .asArray()
      .map((_, index) => filter.lookup(index))
      .filter((entry): entry is PDFName => entry instanceof PDFName);
  }
  return [];
}

function getNumber(dict: PDFDict, key: string, fallback = 0): number {
  const value = dict.lookup(name(key));
  return value instanceof PDFNumber ? value.asNumber() : fallback;
}

/** Channels for gray and RGB images; null for anything a canvas can't represent. */
function getChannels(colorSpace: PDFObject | undefined): 1 | 3 | null {
  if (colorSpace === name("DeviceRGB")) return 3;
  if (colorSpace === name("DeviceGray")) return 1;
  if (!(colorSpace instanceof PDFArray)) return null;

  const family = colorSpace.lookup(0);
  if (family === name("CalRGB")) return 3;
  if (family === name("CalGray")) return 1;
  if (family === name("ICCBased")) {
    const profile = colorSpace.lookup(1);
    if (!(profile instanceof PDFStream)) return null;
    const channels = getNumber(profile.dict, "N");
    return channels === 1 || channels === 3 ? channels : null;
  }
  return null;
}

/** Reverses PNG row prediction, which pdf-lib leaves in place when inflating. */
export function undoPngPrediction(
  data: Uint8Array,
  rowBytes: number,
  pixelBytes: number,
  rows: number,
): Uint8Array {
  const output = new Uint8Array(rowBytes * rows);
  for (let row = 0; row < rows; row++) {
    const source = row * (rowBytes + 1);
    const target = row * rowBytes;
    const type = data[source];
    for (let i = 0; i < rowBytes; i++) {
      const left = i >= pixelBytes ? output[target + i - pixelBytes] : 0;
      const up = row > 0 ? output[target + i - rowBytes] : 0;
      let predicted = 0;
      if (type === 1) predicted = left;
      else if (type === 2) predicted = up;
      else if (type === 3) predicted = (left + up) >> 1;
      else if (type === 4) {
        const corner =
          row > 0 && i >= pixelBytes
            ? output[target + i - rowBytes - pixelBytes]
            : 0;
        const estimate = left + up - corner;
        const toLeft = Math.abs(estimate - left);
        const toUp = Math.abs(estimate - up);
        const toCorner = Math.abs(estimate - corner);
        if (toLeft <= toUp && toLeft <= toCorner) predicted = left;
        else predicted = toUp <= toCorner ? up : corner;
      }
      output[target + i] = data[source + 1 + i] + predicted;
    }
  }
  return output;
}

/**
 * Drops EXIF and ICC segments. PDF viewers ignore both, but browsers would
 * rotate or recolour the image while decoding it.
 */
export function stripJpegProfiles(bytes: Uint8Array): Uint8Array {
  const kept: Uint8Array[] = [bytes.subarray(0, 2)];
  let offset = 2;
  while (offset + 4 <= bytes.length && bytes[offset] === 0xff) {
    const marker = bytes[offset + 1];
    if (marker === 0xda) break;
    const end = offset + 2 + ((bytes[offset + 2] << 8) | bytes[offset + 3]);
    if (marker !== 0xe1 && marker !== 0xe2) {
      kept.push(bytes.subarray(offset, end));
    }
    offset = end;
  }
  kept.push(bytes.subarray(offset));

  const output = new Uint8Array(kept.reduce((sum, p) => sum + p.length, 0));
  let position = 0;
  for (const part of kept) {
    output.set(part, position);
    position += part.length;
  }
  return output;
}

function readImage(stream: PDFRawStream): ImageSource | null {
  const { dict } = stream;
  const channels = getChannels(dict.lookup(name("ColorSpace")));
  if (!channels) return null;
  // Colour-key masks and custom ranges depend on exact sample values.
  if (dict.lookup(name("Mask")) instanceof PDFArray) return null;
  if (dict.has(name("Decode"))) return null;
  // A matte ties the image to a mask of exactly the same dimensions.
  const softMask = dict.lookup(name("SMask"));
  if (softMask instanceof PDFStream && softMask.dict.has(name("Matte"))) {
    return null;
  }

  const filters = getFilters(dict);
  if (filters[filters.length - 1] === name("DCTDecode")) {
    if (filters.length === 1) return { kind: "jpeg", bytes: stream.contents };
    if (dict.has(name("DecodeParms"))) return null;
    const wrapper = dict.context.obj({ Filter: filters.slice(0, -1) });
    const bytes = decodePDFRawStream(
      PDFRawStream.of(wrapper, stream.contents),
    ).decode();
    return { kind: "jpeg", bytes };
  }

  if (getNumber(dict, "BitsPerComponent") !== 8) return null;
  const width = getNumber(dict, "Width");
  const height = getNumber(dict, "Height");
  const rowBytes = width * channels;

  let params = dict.lookup(name("DecodeParms"));
  if (params instanceof PDFArray) {
    if (params.size() !== 1) return null;
    params = params.lookup(0);
  }
  const predictor =
    params instanceof PDFDict ? getNumber(params, "Predictor", 1) : 1;
  if (predictor === 2) return null;

  // Throws for formats it can't decode (JPEG 2000, fax, JBIG2).
  let samples = decodePDFRawStream(stream).decode();
  if (predictor >= 10) {
    if (samples.length < (rowBytes + 1) * height) return null;
    samples = undoPngPrediction(samples, rowBytes, channels, height);
  }
  if (!width || !height || samples.length < rowBytes * height) return null;

  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const source = i * channels;
    pixels[i * 4] = samples[source];
    pixels[i * 4 + 1] = samples[channels === 3 ? source + 1 : source];
    pixels[i * 4 + 2] = samples[channels === 3 ? source + 2 : source];
    pixels[i * 4 + 3] = 255;
  }
  return { kind: "pixels", pixels, width, height };
}

async function encodeJpeg(
  source: ImageSource,
  quality: number,
  maxSize: number,
): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const bitmap = await createImageBitmap(
    source.kind === "jpeg"
      ? new Blob([stripJpegProfiles(source.bytes) as BlobPart], {
          type: "image/jpeg",
        })
      : new ImageData(
          source.pixels as ConstructorParameters<typeof ImageData>[0],
          source.width,
          source.height,
        ),
  );
  try {
    const longest = Math.max(bitmap.width, bitmap.height);
    const scale = maxSize > 0 ? Math.min(1, maxSize / longest) : 1;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is not available");
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality / 100),
    );
    if (!blob) throw new Error("Could not encode image");
    return {
      bytes: new Uint8Array(await blob.arrayBuffer()),
      width: canvas.width,
      height: canvas.height,
    };
  } finally {
    bitmap.close();
  }
}

/** Page images, excluding soft masks, which must stay grayscale. */
function findImages(context: PDFContext): [PDFRef, PDFRawStream][] {
  const masks = new Set<PDFObject>();
  const images: [PDFRef, PDFRawStream][] = [];
  for (const [ref, object] of context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream)) continue;
    if (object.dict.lookup(name("Subtype")) !== name("Image")) continue;
    images.push([ref, object]);
    for (const key of ["SMask", "Mask"]) {
      const mask = object.dict.get(name(key));
      if (mask instanceof PDFRef) masks.add(mask);
    }
  }
  return images.filter(([ref]) => !masks.has(ref));
}

/** pdf-lib writes every object it parsed, so drop those nothing points to. */
function removeUnusedObjects(context: PDFContext) {
  const { Root, Info, Encrypt, ID } = context.trailerInfo;
  const reachable = new Set<PDFObject>();
  const queue: (PDFObject | undefined)[] = [Root, Info, Encrypt, ID];
  while (queue.length > 0) {
    const object = queue.pop();
    if (object instanceof PDFRef) {
      if (reachable.has(object)) continue;
      reachable.add(object);
      queue.push(context.lookup(object));
    } else if (object instanceof PDFArray) {
      for (const entry of object.asArray()) queue.push(entry);
    } else if (object instanceof PDFDict) {
      for (const [, value] of object.entries()) queue.push(value);
    } else if (object instanceof PDFStream) {
      queue.push(object.dict);
    }
  }
  for (const [ref] of context.enumerateIndirectObjects()) {
    if (!reachable.has(ref)) context.delete(ref);
  }
}

function removeMetadata(context: PDFContext) {
  context.trailerInfo.Info = undefined;
  for (const [, object] of context.enumerateIndirectObjects()) {
    if (object instanceof PDFDict) object.delete(name("Metadata"));
    else if (object instanceof PDFStream) object.dict.delete(name("Metadata"));
  }
}

export async function optimizePdf(
  input: ArrayBuffer,
  options: OptimizationOptions,
): Promise<OptimizationResult> {
  const pdf = await PDFDocument.load(input, { updateMetadata: false });
  const { context } = pdf;

  if (options.removeMetadata) removeMetadata(context);

  if (options.removeAnnotations) {
    for (const page of pdf.getPages()) page.node.delete(name("Annots"));
    // Form fields are drawn by annotations, so the form goes with them.
    pdf.catalog.delete(name("AcroForm"));
  }

  const images = findImages(context);
  let imagesCompressed = 0;
  let imagesRemoved = 0;

  for (const [ref, stream] of images) {
    if (options.removeImages) {
      // Pages still draw this object by name, so leave an empty form behind.
      const empty = context.flateStream("", {
        Type: "XObject",
        Subtype: "Form",
        BBox: [0, 0, 0, 0],
      });
      context.assign(ref, empty);
      imagesRemoved++;
      continue;
    }
    if (!options.compressImages) continue;

    try {
      const source = readImage(stream);
      if (!source) continue;
      const encoded = await encodeJpeg(
        source,
        options.imageQuality,
        options.maxImageSize,
      );
      if (encoded.bytes.length >= stream.contents.length) continue;

      const { dict } = stream;
      if (getChannels(dict.lookup(name("ColorSpace"))) === 1) {
        // Canvas always writes three-channel JPEGs.
        dict.set(name("ColorSpace"), name("DeviceRGB"));
      }
      dict.set(name("Width"), PDFNumber.of(encoded.width));
      dict.set(name("Height"), PDFNumber.of(encoded.height));
      dict.set(name("BitsPerComponent"), PDFNumber.of(8));
      dict.set(name("Filter"), name("DCTDecode"));
      dict.delete(name("DecodeParms"));
      context.assign(ref, PDFRawStream.of(dict, encoded.bytes));
      imagesCompressed++;
    } catch (error) {
      // One unusual image shouldn't stop the rest of the file.
      console.warn("Left an image unchanged:", error);
    }
  }

  removeUnusedObjects(context);

  return {
    bytes: await pdf.save({ useObjectStreams: true, addDefaultPage: false }),
    imagesFound: images.length,
    imagesCompressed,
    imagesRemoved,
  };
}
