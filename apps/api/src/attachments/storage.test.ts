import { describe, expect, it } from 'vitest';

import { contentDisposition, fitsQuota, mimeOf, safeName, servedInline } from './storage.js';

describe('the storage limit', () => {
  it('takes a file that ends exactly at the limit', () => {
    expect(fitsQuota(400, 100, 500)).toBe(true);
  });

  it('refuses one byte past it', () => {
    expect(fitsQuota(400, 101, 500)).toBe(false);
  });
});

describe('a file name', () => {
  it('keeps only the last part of a path', () => {
    expect(safeName('../../x.html')).toBe('x.html');
    expect(safeName('C:\\Users\\me\\photo.png')).toBe('photo.png');
  });

  it('is never empty', () => {
    expect(safeName('')).toBe('file');
    expect(safeName('///')).toBe('file');
  });

  it('drops control characters and stays short', () => {
    expect(safeName('a\u0000b\nc.txt')).toBe('abc.txt');
    expect(safeName('x'.repeat(300) + '.png').length).toBeLessThanOrEqual(120);
    expect(safeName('x'.repeat(300) + '.png').endsWith('.png')).toBe(true);
  });
});

describe('what a file is', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const gif = Buffer.from('GIF89a......', 'latin1');
  const webp = Buffer.from('RIFF\u0000\u0000\u0000\u0000WEBP', 'latin1');

  it('is read from its bytes for the pictures shown inline', () => {
    expect(mimeOf(png, 'a.txt')).toBe('image/png');
    expect(mimeOf(jpeg, 'a')).toBe('image/jpeg');
    expect(mimeOf(gif, 'a')).toBe('image/gif');
    expect(mimeOf(webp, 'a')).toBe('image/webp');
  });

  it('is never called a picture by its name alone', () => {
    expect(mimeOf(Buffer.from('<html>'), 'evil.png')).toBe('application/octet-stream');
  });

  it('is named by extension otherwise, for the download', () => {
    expect(mimeOf(Buffer.from('%PDF-1.7'), 'spec.pdf')).toBe('application/pdf');
    expect(mimeOf(Buffer.from('<svg/>'), 'a.svg')).toBe('image/svg+xml');
  });
});

describe('how a file is served', () => {
  it('shows pictures and downloads everything else', () => {
    expect(servedInline('image/png')).toBe(true);
    expect(servedInline('image/svg+xml')).toBe(false);
    expect(servedInline('text/html')).toBe(false);
  });

  it('names the download without letting the name break the header', () => {
    expect(contentDisposition('attachment', '보고서 "최종".pdf')).toBe(
      `attachment; filename="___ ____.pdf"; filename*=UTF-8''%EB%B3%B4%EA%B3%A0%EC%84%9C%20%22%EC%B5%9C%EC%A2%85%22.pdf`,
    );
  });
});
