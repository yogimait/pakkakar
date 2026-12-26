import sharp from 'sharp';

export interface DecodedImage {
  buffer: Buffer;
  mimeType: string;
}

export function decodeBase64Payload(input: string): Buffer {
  const stripped = input.includes(',') && input.trim().startsWith('data:')
    ? input.slice(input.indexOf(',') + 1)
    : input;
  return Buffer.from(stripped, 'base64');
}

/** Converts any uploaded image (PNG/WebP/JPEG...) into a JPEG buffer for Clef. */
export async function toJpeg(imageBuffer: Buffer): Promise<Buffer> {
  return sharp(imageBuffer).rotate().jpeg({ quality: 82 }).toBuffer();
}

export async function toJpegDataUri(imageBuffer: Buffer): Promise<string> {
  const jpeg = await toJpeg(imageBuffer);
  return `data:image/jpeg;base64,${jpeg.toString('base64')}`;
}

/**
 * Deterministic 64-bit difference hash (dHash): grayscale 9x8, compare horizontal
 * neighbours. Returns 16 lowercase hex characters.
 */
export async function computeDhash(imageBuffer: Buffer): Promise<string> {
  const pixels = await sharp(imageBuffer)
    .greyscale()
    .resize(9, 8, { fit: 'fill' })
    .raw()
    .toBuffer();
  let hex = '';
  let nibble = 0;
  let bitCount = 0;
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const left = pixels[row * 9 + col];
      const right = pixels[row * 9 + col + 1];
      nibble = (nibble << 1) | (left < right ? 1 : 0);
      bitCount += 1;
      if (bitCount === 4) {
        hex += nibble.toString(16);
        nibble = 0;
        bitCount = 0;
      }
    }
  }
  return hex;
}
