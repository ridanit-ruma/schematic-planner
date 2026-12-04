import { describe, expect, it } from 'vitest';

import { ApiError, type AttachmentView } from '@/lib/api';

import { attachmentContent, attachmentMarkdown, fileTitle, uploadProblem } from './attachments';

const picture: AttachmentView = {
  token: 't1',
  url: '/api/files/t1/a.png',
  name: 'a [1].png',
  mime: 'image/png',
  size: 10,
  image: true,
};
const pdf: AttachmentView = {
  ...picture,
  url: '/api/files/t2/spec.pdf',
  name: 'spec.pdf',
  mime: 'application/pdf',
  image: false,
};

describe('a file put into a body', () => {
  it('is a picture when it is one, with brackets in its name kept from breaking the Markdown', () => {
    expect(attachmentMarkdown(picture)).toBe('![a \\[1\\].png](/api/files/t1/a.png)');
  });

  it('is a link to download otherwise', () => {
    expect(attachmentMarkdown(pdf)).toBe('[spec.pdf](/api/files/t2/spec.pdf)');
  });

  it('is the same thing as editor blocks', () => {
    expect(attachmentContent(picture)).toEqual({
      type: 'image',
      attrs: { src: '/api/files/t1/a.png', alt: 'a [1].png', title: null },
    });
    expect(attachmentContent(pdf)).toEqual({
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: 'spec.pdf',
          marks: [{ type: 'link', attrs: { href: '/api/files/t2/spec.pdf' } }],
        },
      ],
    });
  });
});

describe('the title of a node made from a file', () => {
  it('is its name without the extension', () => {
    expect(fileTitle('Floor plan.final.png')).toBe('Floor plan.final');
    expect(fileTitle('README')).toBe('README');
    expect(fileTitle('.env')).toBe('.env');
  });
});

describe('a refused upload', () => {
  it('says which limit it hit', () => {
    const quota = uploadProblem(new ApiError(413, 'x', undefined, 'quota'));
    const large = uploadProblem(new ApiError(413, 'x', undefined, 'file'));
    expect(String(quota)).not.toBe(String(large));
  });

  it('says when the full storage is the workspace owner’s rather than yours', () => {
    const own = uploadProblem(new ApiError(413, 'x', undefined, 'quota'));
    const owners = uploadProblem(new ApiError(413, 'x', undefined, 'owner-quota'));
    expect(String(owners)).not.toBe(String(own));
  });

  it('passes anything else through', () => {
    const other = new ApiError(500, 'boom');
    expect(uploadProblem(other)).toBe(other);
  });
});
