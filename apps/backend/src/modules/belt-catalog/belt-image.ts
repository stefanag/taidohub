import { BELT_IMAGE_TYPES, type BeltImageType } from '@repo/contracts/ranks';

/**
 * Checks an uploaded belt picture: its bytes must be the type it claims
 * (PNG, JPEG, WebP or SVG). An SVG must be a plain drawing: no script, event
 * handler, embedded document, entity or link out of the file. It is also
 * served with a sandboxing Content-Security-Policy and shown with `<img>`, so
 * this is the first of two guards, not the only one.
 *
 * Returns the reason it is refused, or null when it is fine.
 */
export function checkBeltImage(contentType: string, data: Buffer): string | null {
  const type = contentType.split(';')[0]!.trim().toLowerCase();
  if (!(BELT_IMAGE_TYPES as readonly string[]).includes(type)) {
    return `Unsupported picture type "${type}".`;
  }
  if (data.length === 0) return 'The picture is empty.';
  if (detect(data) !== type) return `The file is not a ${type} picture.`;
  if (type === 'image/svg+xml') return checkSvg(data.toString('utf8'));
  return null;
}

/** The picture type the bytes are, by their signature; null when none fits. */
function detect(data: Buffer): BeltImageType | null {
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'image/jpeg';
  if (
    data.subarray(0, 4).toString('latin1') === 'RIFF' &&
    data.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return 'image/webp';
  }
  const head = data
    .subarray(0, 2048)
    .toString('utf8')
    .replace(/^\uFEFF/, '')
    .trimStart();
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(head)) {
    return 'image/svg+xml';
  }
  return null;
}

const SVG_FORBIDDEN: [RegExp, string][] = [
  [/<script[\s>/]/i, 'a script'],
  [/<foreignObject[\s>/]/i, 'an embedded document'],
  [/<(iframe|embed|object)[\s>/]/i, 'an embedded document'],
  [/<!ENTITY/i, 'an entity'],
  [/\son[a-z]+\s*=/i, 'an event handler'],
  [/javascript:/i, 'a script link'],
];

function checkSvg(svg: string): string | null {
  for (const [pattern, what] of SVG_FORBIDDEN) {
    if (pattern.test(svg)) return `The SVG contains ${what}.`;
  }
  // Links may only point inside the drawing itself (gradients, symbols).
  for (const match of svg.matchAll(/\s(?:xlink:)?href\s*=\s*(["'])(.*?)\1/gi)) {
    if (!match[2]!.trim().startsWith('#')) return 'The SVG links outside itself.';
  }
  if (/url\(\s*["']?\s*(?!#)/i.test(svg)) return 'The SVG links outside itself.';
  return null;
}
