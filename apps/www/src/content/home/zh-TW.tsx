import type { PageMeta } from '@/content/types';

import { DocsLink, HomePage, LINK_KEYS, type HomeCopy } from './HomePage';

const locale = 'zh-TW';

export const meta: PageMeta = {
  title: 'Schematic Planner — 沒有極限的計畫',
  description:
    '在二維中規劃任何事：圖表與文件並排、彼此連結，計畫需要多寬多深就多寬多深。與他人和 AI 代理即時協作編輯。開源。',
};

const copy: HomeCopy = {
  headline: '沒有極限的計畫。',
  lede: 'Schematic Planner 是一款二維的規劃工具。畫出計畫、寫下計畫、把每個部分彼此相連，計畫要走多遠就走多遠——無論是一趟週末旅行，還是一間公司的創立。',
  start: '建立計畫',
  guide: '閱讀指南',
  heroAlt: '畫布上的咖啡館開業計畫：空間、菜單、人員和開幕四個框以線相連，一張卡片上留著一個問題。',
  sections: [
    {
      title: '與計畫一樣寬廣、一樣深入',
      body: [
        '畫布沒有盡頭。框裡套框，計畫旁邊放計畫，再用專案和資料夾把它們收攏。你只要說明什麼屬於哪裡、什麼要等什麼；版面自動跟上，你親手移動過的東西會留在你放的位置。',
      ],
    },
    {
      title: '畫出來，或寫出來',
      body: [
        '有的計畫是一張地圖，有的是一頁文字。計畫可以是由元件和連線組成的圖表，也可以是有標題、表格和清單的文件；圖表上的每張卡片也都有自己的一頁。照片和檔案直接拖進來即可。',
      ],
      shot: {
        src: '/home/document.png',
        alt: '同一專案中的文件：飲品價格表、清單，以及指向圖表卡片的連結。',
      },
    },
    {
      title: '一切都能相連',
      body: [
        <>
          {'在任何能寫字的地方輸入 '}
          {LINK_KEYS}
          {
            '，就能連結到另一個計畫或其中的某張卡片。按住 Ctrl 點擊即可前往。計畫不再是一張圖，而是一張可以漫遊的網。'
          }
        </>,
      ],
    },
    {
      title: '一個計畫，所有檢視',
      body: [
        '同一個計畫可以看成畫布、表格、依狀態分欄的看板、依日期排列的時間軸，或矩陣。沒有副本：在看板上移動卡片，畫布上也已經移過去了。',
      ],
      shot: {
        src: '/home/board.png',
        alt: '以看板顯示的咖啡館計畫：卡片依「想法」到「完成」分欄。',
      },
    },
    {
      title: '即時協作',
      body: [
        '多人同時編輯同一個計畫，彼此的修改即時可見。每一次修改都會保留，隨時可以回到先前的版本。',
        <>
          {
            'AI 代理也能加入。只要一個 URL 和一把金鑰，它就能讀取並繪製你正在看的同一個計畫，遇到不確定之處會留下備註，而不是亂猜。'
          }
          <DocsLink locale={locale}>{'代理工具'}</DocsLink>
        </>,
      ],
    },
    {
      title: '完全屬於你',
      body: [
        '以 AGPL-3.0 開源，只要 Node 和 Postgres 就能在你自己的伺服器上執行。任何計畫都能隨時匯出為 Markdown 檔案和 Obsidian Canvas。',
        '坦白說，目前仍是 pre-alpha：以上功能今天都能用，但還不會寄送電子郵件，所以邀請是一條需要你自己轉交的連結。',
      ],
    },
  ],
  source: '閱讀原始碼',
  orGuide: '或從指南開始',
};

export default function Home() {
  return <HomePage locale={locale} copy={copy} />;
}
