import type { PageMeta } from '@/content/types';

import { DocsLink, HomePage, LINK_KEYS, type HomeCopy } from './HomePage';

const locale = 'en';

export const meta: PageMeta = {
  title: 'Schematic Planner — planning without limits',
  description:
    'Plan anything in two dimensions: diagrams and documents side by side, linked to each other, as wide and as deep as the plan needs. Edit together, live, with people and AI agents. Open source.',
};

const copy: HomeCopy = {
  headline: 'Planning without limits.',
  lede: 'Schematic Planner is a planner in two dimensions. A weekend trip, a move, a wedding, a thesis, an app launch, a new company: plan any of it. Draw it, write it, link every part to every other, and take it as wide and as deep as the plan needs.',
  start: 'Start a plan',
  guide: 'Read the guide',
  heroAlt:
    'A plan for opening a café on the canvas: boxes for the space, the menu, the people and the launch, joined by lines, with a question left on one card.',
  sections: [
    {
      title: 'As wide and as deep as the plan',
      body: [
        'The canvas does not end. Put boxes inside boxes, plans beside plans, projects and folders around them. You say what belongs where and what waits on what; the layout follows, and anything you move by hand stays where you put it.',
      ],
    },
    {
      title: 'Draw it, or write it',
      body: [
        'Some plans are a map and some are a page. A plan can be a diagram of parts and lines, or a document with headings, tables and checklists, and every card on a diagram has a page of its own. Drop photos and files straight in.',
      ],
      shot: {
        src: '/home/document.png',
        alt: 'A document in the same project: a table of drinks and prices, a checklist, and links to cards on the diagram.',
      },
    },
    {
      title: 'Everything links',
      body: [
        <>
          {'Type '}
          {LINK_KEYS}
          {
            ' anywhere you write to link to another plan, or to one card in it. Ctrl-click follows the link. A plan stops being one picture and becomes a web you can walk through.'
          }
        </>,
      ],
    },
    {
      title: 'One plan, five ways to see it',
      body: [
        'The same plan reads as a canvas, a table, a board by status, a timeline by date, or a matrix. Nothing is copied: move a card on the board and the canvas has moved with it.',
      ],
      shot: {
        src: '/home/board.png',
        alt: 'The café plan as a board, its cards in columns from Idea to Done.',
      },
    },
    {
      title: 'Real-time collaboration',
      body: [
        "Several people edit one plan at once and watch each other's changes arrive. Every change is kept, so an earlier version is always there to go back to.",
        <>
          {
            'An AI agent can join in too. Connect it with one URL and one key, and it reads and draws in the same plan you are looking at, leaving a note where it is unsure instead of guessing. '
          }
          <DocsLink locale={locale}>{'The agent tools'}</DocsLink>
        </>,
      ],
    },
    {
      title: 'Open source, run it yourself',
      body: [
        'An AGPL-3.0 open source project that anyone can install and run themselves. Every feature schematic-planner.com offers works the same, and all your data stays in your own storage.',
      ],
    },
  ],
  source: 'Read the source',
  orGuide: 'Or start with the guide',
};

export default function Home() {
  return <HomePage locale={locale} copy={copy} />;
}
