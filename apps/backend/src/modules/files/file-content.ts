/** The bare media type of a `Content-Type` header: lower case, without parameters. */
export function mediaType(contentType: string | undefined): string {
  return (contentType ?? '').split(';')[0]!.trim().toLowerCase();
}

/**
 * Checks an uploaded file against the types its purpose allows: the type it
 * claims must be allowed, and for the types recognised here (PNG, JPEG,
 * WebP, SVG, PDF) its bytes must really be that type. An SVG must be a plain
 * drawing: no script, event handler, embedded document, entity or link out
 * of the file. Files are also served with a sandboxing
 * Content-Security-Policy, so this is the first of two guards, not the only
 * one.
 *
 * Returns the reason it is refused, or null when it is fine.
 */
export function checkFileContent(
  type: string,
  data: Buffer,
  allowedTypes: readonly string[],
): string | null {
  if (!allowedTypes.includes(type)) return `The type "${type}" is not allowed here.`;
  if (data.length === 0) return 'The file is empty.';
  if (SIGNED_TYPES.includes(type) && detect(data) !== type) {
    return `The file is not ${type}.`;
  }
  if (type === 'image/svg+xml') return checkSvg(data.toString('utf8'));
  return null;
}

/** Types whose content is checked by its signature. Add a type here and to `detect` together. */
const SIGNED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'application/pdf'];

/** The type the bytes are, by their signature; null when none fits. */
function detect(data: Buffer): string | null {
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'image/jpeg';
  if (data.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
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
