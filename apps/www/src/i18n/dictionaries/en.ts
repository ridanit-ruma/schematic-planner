/** The words around every page — the header, the footer, the site's name in a card. */
export const en = {
  site: {
    tagline: 'Planning without limits.',
    ogAlt: 'A plan for opening a café, on the canvas',
  },
  nav: {
    guide: 'Guide',
    docs: 'Docs',
    source: 'Source',
    openApp: 'Open the app',
    language: 'Language',
  },
  footer: {
    about:
      'Plan anything in two dimensions: draw it, write it, link it, with people and agents alike.',
    product: 'Product',
    connectAgent: 'Connect an agent',
    source: 'Source',
    repository: 'Repository',
    issues: 'Issues',
    runItYourself: 'Run it yourself',
    legal: 'Legal',
    terms: 'Terms',
    privacy: 'Privacy',
  },
};

type Widen<T> = T extends string ? string : { readonly [K in keyof T]: Widen<T[K]> };

export type Dictionary = Widen<typeof en>;
