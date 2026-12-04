import Link from 'next/link';
import type { ReactNode } from 'react';

import { Band, Shot } from '@/components/Sections';
import { appUrl } from '@/lib/app-url';
import { REPO_URL } from '@/lib/links';
import { localePath, type Locale } from '@/i18n/locales';

/** One section: a heading, its paragraphs, and a screenshot when it has one. */
interface Section {
  title: string;
  body: ReactNode[];
  shot?: { src: string; alt: string };
}

/** Everything on the home page that changes with the language. */
export interface HomeCopy {
  headline: string;
  lede: string;
  start: string;
  guide: string;
  heroAlt: string;
  sections: Section[];
  source: string;
  orGuide: string;
}

const H2 = 'text-xl font-medium tracking-[-0.02em] text-ink';
const P = 'mt-3 max-w-[62ch] text-base leading-[1.65] text-ink-muted';

/** The home page's layout; each language's file gives it the words. */
export function HomePage({ locale, copy }: { locale: Locale; copy: HomeCopy }) {
  const last = copy.sections.length - 1;
  return (
    <>
      <section className="mx-auto max-w-5xl px-5 pt-14 pb-12 sm:px-6 sm:pt-20 sm:pb-16">
        <h1 className="max-w-[18ch] text-2xl leading-[1.12] font-semibold tracking-[-0.035em] text-ink sm:text-3xl">
          {copy.headline}
          <br />
          Schematic Planner
        </h1>
        <p className="mt-5 max-w-[56ch] text-base leading-relaxed text-ink-muted">{copy.lede}</p>
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <a
            href={appUrl()}
            className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-ink shadow-[inset_0_1px_0_0_rgb(255_255_255/0.2)] transition-colors hover:bg-accent-hover"
          >
            {copy.start}
          </a>
          <Link
            href={localePath(locale, '/guide')}
            className="rounded-md border border-rule bg-surface-2 px-4 py-2 text-sm text-ink transition-colors hover:border-rule-strong hover:bg-surface-3"
          >
            {copy.guide}
          </Link>
        </div>
        <div className="mt-12">
          <Shot src="/home/hero.png" alt={copy.heroAlt} />
        </div>
      </section>

      {copy.sections.map((section, index) => (
        <Band key={section.title}>
          <h2 className={H2}>{section.title}</h2>
          {section.body.map((paragraph, at) => (
            <p key={at} className={P}>
              {paragraph}
            </p>
          ))}
          {section.shot ? (
            <div className="mt-8">
              <Shot src={section.shot.src} alt={section.shot.alt} />
            </div>
          ) : null}
          {index === last ? (
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a
                href={REPO_URL}
                className="rounded-md border border-rule bg-surface-2 px-4 py-2 text-sm text-ink transition-colors hover:border-rule-strong hover:bg-surface-3"
              >
                {copy.source}
              </a>
              <Link href={localePath(locale, '/guide')} className="text-sm text-accent underline">
                {copy.orGuide}
              </Link>
            </div>
          ) : null}
        </Band>
      ))}
    </>
  );
}

/** The `[[` a reader types, set the way the app sets an identifier. */
export const LINK_KEYS = <code className="slug">[[</code>;

/** A link to the agent tools reference, in the page's language. */
export function DocsLink({ locale, children }: { locale: Locale; children: ReactNode }) {
  return (
    <Link href={localePath(locale, '/docs')} className="text-accent underline">
      {children}
    </Link>
  );
}
