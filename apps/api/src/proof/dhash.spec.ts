import sharp from 'sharp';
import { computeDhash, toJpegDataUri } from './dhash';
import { hammingDistance, isDuplicateDhash } from '../vault/ledger.logic';

async function patternImage(seed: number, width = 96, height = 96): Promise<Buffer> {
  const raw = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 3;
      raw[index] = ((x * 7 + y * 3 + seed * 31) % 256);
      raw[index + 1] = ((x * 2 + y * 11 + seed * 17) % 256);
      raw[index + 2] = ((x + y * 5 + seed * 13) % 256);
    }
  }
  return sharp(raw, { raw: { width, height, channels: 3 } }).png().toBuffer();
}

describe('dHash perceptual hashing', () => {
  it('returns a stable 16-char hex hash for the same image', async () => {
    const image = await patternImage(1);
    const first = await computeDhash(image);
    const second = await computeDhash(image);
    expect(first).toMatch(/^[0-9a-f]{16}$/);
    expect(first).toBe(second);
  });

  it('keeps a re-encoded copy close and separates different images', async () => {
    const original = await patternImage(2);
    const reencoded = await sharp(original).jpeg({ quality: 60 }).toBuffer();
    const other = await patternImage(9);
    const originalHash = await computeDhash(original);
    const reencodedHash = await computeDhash(reencoded);
    const otherHash = await computeDhash(other);
    expect(hammingDistance(originalHash, reencodedHash)).toBeLessThanOrEqual(8);
    expect(isDuplicateDhash(reencodedHash, [originalHash])).toBe(true);
    expect(isDuplicateDhash(otherHash, [originalHash])).toBe(false);
  });

  it('converts uploads to a JPEG data URI for Clef', async () => {
    const image = await patternImage(3);
    const uri = await toJpegDataUri(image);
    expect(uri.startsWith('data:image/jpeg;base64,')).toBe(true);
    const decoded = Buffer.from(uri.split(',')[1], 'base64');
    expect(decoded.subarray(0, 2).toString('hex')).toBe('ffd8');
  });

  it('rejects non-image bytes', async () => {
    await expect(computeDhash(Buffer.from('not an image'))).rejects.toBeTruthy();
  });
});
