import type { PageMeta } from '@/content/types';

import { DocsLink, HomePage, LINK_KEYS, type HomeCopy } from './HomePage';

const locale = 'zh-CN';

export const meta: PageMeta = {
  title: 'Schematic Planner — 没有极限的计划',
  description:
    '在二维中规划任何事：图表与文档并排、彼此链接，计划需要多宽多深就多宽多深。与他人和 AI 智能体实时协作编辑。开源。',
};

const copy: HomeCopy = {
  headline: '没有极限的计划。',
  lede: 'Schematic Planner 是一款二维规划工具。画出计划、写下计划、把每个部分彼此相连，计划要走多远就走多远——无论是一次周末旅行，还是一家公司的创立。',
  start: '创建计划',
  guide: '阅读指南',
  heroAlt: '画布上的咖啡馆开业计划：空间、菜单、人员和开业四个框由线相连，一张卡片上留着一个问题。',
  sections: [
    {
      title: '与计划一样宽广、一样深入',
      body: [
        '画布没有尽头。框里套框，计划旁边放计划，再用项目和文件夹把它们收拢。你只需说明什么属于哪里、什么要等什么；布局自动跟上，你亲手挪动过的东西会留在你放的位置。',
      ],
    },
    {
      title: '画出来，或写出来',
      body: [
        '有的计划是一张地图，有的是一页文字。计划可以是由部件和连线组成的图表，也可以是带标题、表格和清单的文档；图表上的每张卡片也都有自己的一页。照片和文件直接拖进来即可。',
      ],
      shot: {
        src: '/home/document.png',
        alt: '同一项目中的文档：饮品价格表、清单，以及指向图表卡片的链接。',
      },
    },
    {
      title: '一切皆可相连',
      body: [
        <>
          {'在任何可以写字的地方输入 '}
          {LINK_KEYS}
          {
            '，就能链接到另一个计划或其中的某张卡片。按住 Ctrl 点击即可跳转。计划不再是一张图，而是一张可以漫游的网。'
          }
        </>,
      ],
    },
    {
      title: '一个计划，所有视图',
      body: [
        '同一个计划可以看作画布、表格、按状态分列的看板、按日期排列的时间线，或矩阵。没有副本：在看板上挪动卡片，画布上也已经挪过去了。',
      ],
      shot: { src: '/home/board.png', alt: '以看板显示的咖啡馆计划：卡片从“想法”到“完成”分列。' },
    },
    {
      title: '实时协作',
      body: [
        '多人同时编辑同一个计划，彼此的修改即时可见。每一次修改都会保留，随时可以回到之前的版本。',
        <>
          {
            'AI 智能体也能加入。只需一个 URL 和一个密钥，它就能读取并绘制你正在看的同一个计划，遇到不确定之处会留下备注，而不是瞎猜。'
          }
          <DocsLink locale={locale}>{'智能体工具'}</DocsLink>
        </>,
      ],
    },
    {
      title: '完全属于你',
      body: [
        '以 AGPL-3.0 开源，只需 Node 和 Postgres 就能在你自己的服务器上运行。任何计划都可以随时导出为 Markdown 文件和 Obsidian Canvas。',
        '坦白说，目前仍是 pre-alpha：以上功能今天都能用，但还不会发送邮件，所以邀请是一条需要你自己转交的链接。',
      ],
    },
  ],
  source: '阅读源码',
  orGuide: '或从指南开始',
};

export default function Home() {
  return <HomePage locale={locale} copy={copy} />;
}
