import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { Markdown } from './markdown';

describe('Markdown', () => {
  it('draws a body parsed once for one card with the other card’s own boxes', () => {
    const body = '- [ ] write\n- [x] **read**';
    const live = renderToStaticMarkup(<Markdown body={body} onToggleTask={() => undefined} />);
    const shared = renderToStaticMarkup(<Markdown body={body} />);

    expect(live).toContain('<strong>read</strong>');
    expect(live).not.toContain('disabled');
    expect(shared.match(/disabled=""/g)).toHaveLength(2);
    expect(shared).toContain('checked=""');
  });

  it('draws a changed body anew', () => {
    expect(renderToStaticMarkup(<Markdown body="one" />)).toContain('one');
    expect(renderToStaticMarkup(<Markdown body="two" />)).toContain('two');
  });
});
