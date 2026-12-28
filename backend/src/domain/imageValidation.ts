export const MAX_LOGO_BYTES = 5 * 1024 * 1024; // 5 MB

export interface ValidatedImageInfo {
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  ext: 'png' | 'jpg' | 'webp';
  width: number;
  height: number;
}

function parsePngDimensions(buf: Buffer): { width: number; height: number } | null {
  // PNG signature (8 bytes) + IHDR chunk length (4) + "IHDR" (4) + width (4) + height (4) = 24 bytes min
  if (buf.length < 24) return null;
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!buf.subarray(0, 8).equals(sig)) return null;
  if (buf.subarray(12, 16).toString('ascii') !== 'IHDR') return null;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height };
}

function parseJpegDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) return null;
  let offset = 2;
  while (offset + 4 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (offset < buf.length && buf[offset] === 0xff) offset += 1;
    if (offset >= buf.length) break;
    const marker = buf[offset];
    offset += 1;
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue;
    }
    if (offset + 2 > buf.length) break;
    const segLen = buf.readUInt16BE(offset);
    if (segLen < 2 || offset + segLen > buf.length) break;
    // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
    if (
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)
    ) {
      if (offset + 7 > buf.length) break;
      const height = buf.readUInt16BE(offset + 3);
      const width = buf.readUInt16BE(offset + 5);
      return { width, height };
    }
    offset += segLen;
  }
  return null;
}

function parseWebpDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 30) return null;
  if (buf.subarray(0, 4).toString('ascii') !== 'RIFF') return null;
  if (buf.subarray(8, 12).toString('ascii') !== 'WEBP') return null;
  const chunk = buf.subarray(12, 16).toString('ascii');
  if (chunk === 'VP8X' && buf.length >= 30) {
    const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return { width, height };
  }
  if (chunk === 'VP8 ' && buf.length >= 30) {
    if (buf[23] !== 0x9d || buf[24] !== 0x01 || buf[25] !== 0x2a) return null;
    const width = buf.readUInt16LE(26) & 0x3fff;
    const height = buf.readUInt16LE(28) & 0x3fff;
    return { width, height };
  }
  if (chunk === 'VP8L' && buf.length >= 25) {
    if (buf[20] !== 0x2f) return null;
    const b0 = buf[21];
    const b1 = buf[22];
    const b2 = buf[23];
    const b3 = buf[24];
    const width = 1 + (((b1 & 0x3f) << 8) | b0);
    const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
    return { width, height };
  }
  return null;
}

/**
 * Validates raw image buffer using binary signatures (magic bytes) and parses image dimensions.
 * Rejects executables, non-image files, corrupted headers, and unreasonable dimensions.
 */
export function validateImageBuffer(buf: Buffer, declaredMime?: string): ValidatedImageInfo {
  if (!Buffer.isBuffer(buf) || buf.length === 0) {
    throw new Error('Image file is empty');
  }
  if (buf.length > MAX_LOGO_BYTES) {
    throw new Error('Logo exceeds maximum allowed size of 5 MB');
  }

  // Explicitly reject Windows MZ/PE executables or ELF/SVG/HTML payloads
  if (buf.length >= 2 && buf[0] === 0x4d && buf[1] === 0x5a) {
    throw new Error('Executable files are not permitted');
  }

  const png = parsePngDimensions(buf);
  if (png) {
    if (declaredMime && declaredMime !== 'image/png') {
      throw new Error('Declared MIME type does not match PNG image signature');
    }
    assertDimensions(png.width, png.height);
    return { mimeType: 'image/png', ext: 'png', ...png };
  }

  const jpg = parseJpegDimensions(buf);
  if (jpg) {
    if (declaredMime && declaredMime !== 'image/jpeg' && declaredMime !== 'image/jpg') {
      throw new Error('Declared MIME type does not match JPEG image signature');
    }
    assertDimensions(jpg.width, jpg.height);
    return { mimeType: 'image/jpeg', ext: 'jpg', ...jpg };
  }

  const webp = parseWebpDimensions(buf);
  if (webp) {
    if (declaredMime && declaredMime !== 'image/webp') {
      throw new Error('Declared MIME type does not match WebP image signature');
    }
    assertDimensions(webp.width, webp.height);
    return { mimeType: 'image/webp', ext: 'webp', ...webp };
  }

  throw new Error('Unsupported or corrupted image file. Only valid PNG, JPG, and WebP images are allowed.');
}

function assertDimensions(width: number, height: number): void {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 16 || height < 16) {
    throw new Error('Image dimensions must be at least 16x16 pixels');
  }
  if (width > 4096 || height > 4096) {
    throw new Error('Image dimensions must not exceed 4096x4096 pixels');
  }
}
