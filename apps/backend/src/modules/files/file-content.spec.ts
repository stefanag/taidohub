import { describe, expect, it } from 'vitest';

import { checkFileContent, mediaType } from './file-content.js';

const IMAGES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
const checkBeltImage = (type: string, data: Buffer) =>
  checkFileContent(mediaType(type), data, IMAGES);

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const webp = Buffer.concat([
  Buffer.from('RIFF'),
  Buffer.from([0, 0, 0, 0]),
  Buffer.from('WEBPVP8 '),
]);
const svg = (body: string) =>
  Buffer.from(`<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`);

describe('checkFileContent', () => {
  it('accepts PNG, JPEG, WebP and a plain SVG', () => {
    expect(checkBeltImage('image/png', png)).toBeNull();
    expect(checkBeltImage('image/jpeg', jpeg)).toBeNull();
    expect(checkBeltImage('image/webp', webp)).toBeNull();
    expect(
      checkBeltImage(
        'image/svg+xml; charset=utf-8',
        svg('<defs><linearGradient id="g"/></defs><rect fill="url(#g)"/><use href="#g"/>'),
      ),
    ).toBeNull();
  });

  it('refuses other types, empty files and bytes that are another type', () => {
    expect(checkBeltImage('image/gif', Buffer.from('GIF89a'))).toMatch(/not allowed/);
    expect(checkBeltImage('image/png', Buffer.alloc(0))).toMatch(/empty/);
    expect(checkBeltImage('image/png', jpeg)).toMatch(/not image\/png/);
    expect(checkBeltImage('image/svg+xml', Buffer.from('<html><body/></html>'))).toMatch(
      /not image/,
    );
  });

  it.each([
    ['a script', '<script>alert(1)</script>'],
    ['an event handler', '<rect onload="alert(1)"/>'],
    ['an embedded document', '<foreignObject><div/></foreignObject>'],
    ['a script link', '<a href="javascript:alert(1)"><rect/></a>'],
    ['an outside link', '<image href="https://example.com/x.png"/>'],
    ['an outside url()', '<rect style="fill: url(https://example.com/x)"/>'],
  ])('refuses an SVG with %s', (_what, body) => {
    expect(checkBeltImage('image/svg+xml', svg(body))).not.toBeNull();
  });

  it('refuses an SVG that declares entities', () => {
    const withEntity = Buffer.from(
      '<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY x "y">]><svg xmlns="http://www.w3.org/2000/svg"/>',
    );
    expect(checkBeltImage('image/svg+xml', withEntity)).not.toBeNull();
  });

  it('checks a PDF by its signature when the purpose allows PDFs', () => {
    const pdf = Buffer.from('%PDF-1.7\n');
    expect(checkFileContent('application/pdf', pdf, ['application/pdf'])).toBeNull();
    expect(checkFileContent('application/pdf', png, ['application/pdf'])).toMatch(
      /not application/,
    );
    expect(checkFileContent('application/pdf', pdf, IMAGES)).toMatch(/not allowed/);
  });

  it('accepts other allowed types as they are', () => {
    expect(checkFileContent('text/plain', Buffer.from('hej'), ['text/plain'])).toBeNull();
  });
});

describe('mediaType', () => {
  it('drops parameters and case', () => {
    expect(mediaType('Image/SVG+xml; charset=utf-8')).toBe('image/svg+xml');
    expect(mediaType(undefined)).toBe('');
  });
});
