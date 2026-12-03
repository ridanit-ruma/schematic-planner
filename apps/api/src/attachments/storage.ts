/**
 * The rules about attachment bytes, kept apart from Nest so they can be tested
 * without a database or a request.
 */

/** Whether `incoming` more bytes still fit under `limit` for an account using `used`. */
export function fitsQuota(used: number, incoming: number, limit: number): boolean {
  return used + incoming <= limit;
}

const NAME_MAX = 120;

/**
 * A name fit to show and to put in a header: the last part of whatever path the
 * browser sent, without control characters, and short. Never used as a path on
 * disk — the file is stored under its token.
 */
export function safeName(raw: string): string {
  // eslint-disable-next-line no-control-regex
  const base = (raw.split(/[/\\]/).pop() ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (base === '' || base === '.' || base === '..') return 'file';
  if (base.length <= NAME_MAX) return base;
  const dot = base.lastIndexOf('.');
  const extension = dot > 0 && base.length - dot <= 10 ? base.slice(dot) : '';
  return base.slice(0, NAME_MAX - extension.length) + extension;
}

/** Pictures a browser may show from our origin. SVG is not one: it can carry script. */
const INLINE = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

export function servedInline(mime: string): boolean {
  return INLINE.has(mime);
}

const BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  svg: 'image/svg+xml',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  json: 'application/json',
  zip: 'application/zip',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  mp4: 'video/mp4',
  mp3: 'audio/mpeg',
};

/**
 * What a file is. A picture is recognised from its bytes, never from its name,
 * because a picture is what gets shown inline; anything else is only ever
 * downloaded, so its extension is enough to label it.
 */
export function mimeOf(head: Buffer, name: string): string {
  const starts = (bytes: number[], at = 0) => bytes.every((byte, i) => head[at + i] === byte);
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (starts([0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (
    head.subarray(0, 6).toString('latin1') === 'GIF87a' ||
    head.subarray(0, 6).toString('latin1') === 'GIF89a'
  ) {
    return 'image/gif';
  }
  if (
    head.subarray(0, 4).toString('latin1') === 'RIFF' &&
    head.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return 'image/webp';
  }
  const extension = name.includes('.') ? (name.split('.').pop() ?? '').toLowerCase() : '';
  const named = BY_EXTENSION[extension];
  return named !== undefined && !INLINE.has(named) ? named : 'application/octet-stream';
}

/** A Content-Disposition carrying any name: an ASCII fallback and the UTF-8 original. */
export function contentDisposition(kind: 'inline' | 'attachment', name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]|["\\]/g, '_');
  // RFC 5987 does not allow ' ( ) * unencoded, which encodeURIComponent leaves.
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}
