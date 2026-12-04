import type { JSONContent } from '@tiptap/core';

import { t } from '@/i18n';
import { ApiError, type AttachmentView } from '@/lib/api';

/** Markdown's own brackets and backslash, which would end a link's text early. */
function escapeLabel(text: string): string {
  return text.replace(/[\\[\]]/g, (char) => `\\${char}`);
}

/** A stored file as a body says it: a picture shown, anything else a link. */
export function attachmentMarkdown(file: AttachmentView): string {
  const label = escapeLabel(file.name);
  return file.image ? `![${label}](${file.url})` : `[${label}](${file.url})`;
}

/** The same, as editor blocks, for dropping into the editor at a point. */
export function attachmentContent(file: AttachmentView): JSONContent {
  if (file.image) {
    return { type: 'image', attrs: { src: file.url, alt: file.name, title: null } };
  }
  return {
    type: 'paragraph',
    content: [
      { type: 'text', text: file.name, marks: [{ type: 'link', attrs: { href: file.url } }] },
    ],
  };
}

/** What a node made from a file is called: its name, without the extension. */
export function fileTitle(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

/** A refusal of an upload or a new plan said in the reader's language, naming the limit it hit. */
export function uploadProblem(cause: unknown): unknown {
  if (!(cause instanceof ApiError) || cause.status !== 413) return cause;
  const words = t().plan.files;
  const message =
    cause.reason === 'quota'
      ? words.overQuota
      : cause.reason === 'owner-quota'
        ? words.overOwnersQuota
        : words.tooLarge;
  return new ApiError(413, message);
}
