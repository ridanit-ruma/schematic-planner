import type { ReactNode } from 'react';

import type { Messages } from '../en';

export const account: Messages['account'] = {
  storage: {
    documentTitle: '儲存空間',
    intro:
      '你擁有的工作區中的一切都計入這裡：計畫、其版本和歷史，以及其中的圖片和檔案，無論是誰加入的。永久刪除計畫會釋出它佔用的空間。',
    used: (used: string, limit: string) => `已用 ${used}，共 ${limit}`,
    nearlyFull: '快滿了。超出上限的上傳會被拒絕。',
    empty: {
      title: '還沒有儲存任何檔案',
      body: '把圖片或檔案拖到計畫或節點上，就會保存在這裡。',
    },
    columns: {
      file: '檔案',
      plan: '計畫',
      size: '大小',
      added: '加入時間',
      actions: '操作',
      workspace: '工作區',
      plans: '計畫',
      history: '版本和歷史',
      files: '檔案',
    },
    tier: (name: string) => `${name} 等級`,
    workspacesTitle: '依工作區',
    filesTitle: '檔案',
    inTrash: (title: string) => `${title}（在垃圾桶中）`,
    remove: '刪除',
    removeNote: '刪除檔案會立即釋出空間。計畫中原本顯示它的位置會留下失效的圖片或連結。',
  },
  layout: {
    title: '帳號',
    tabAccount: '帳號',
    tabKeys: 'MCP 金鑰',
    tabStorage: '儲存空間',
  },
  documentTitle: '帳號',
  client: {
    unknown: '未知的用戶端',
    unknownBrowser: '未知的瀏覽器',
    unknownPlatform: '未知的平台',
    on: (browser: string, platform: string) => `${platform} 上的 ${browser}`,
  },
  picture: {
    title: '大頭貼',
    body: '會顯示在所有出現你的地方：成員清單、計畫的歷史紀錄，以及你在畫布上的游標。',
    add: '新增大頭貼',
    replace: '更換',
    modalTitle: '你的大頭貼',
  },
  avatarEditor: {
    unreadable: '無法將這個檔案讀取為圖片。',
    zoom: '縮放',
    hint: (size: number) => `拖曳圖片以調整位置。將儲存為 ${size}×${size} 的正方形。`,
    saving: '儲存中…',
    save: '儲存大頭貼',
  },
  name: {
    title: '名稱',
    emailNote: (email: ReactNode) => (
      <>
        與你共用工作區的人會看到這個名稱。你的電子郵件是 {email}
        ；變更電子郵件需要寄信功能，目前尚未實作。
      </>
    ),
    label: '顯示名稱',
  },
  password: {
    title: '密碼',
    body: '變更密碼會登出其他所有工作階段。如果你是因為懷疑密碼外洩而變更，這正是用意所在。',
    current: '目前的密碼',
    new: '新密碼',
    newHint: '8 到 20 個字元。',
    changed: '密碼已變更',
    change: '變更密碼',
  },
  motion: {
    title: '動態效果',
    all: '動畫',
    allHint: 'Schematic Planner 中的所有動態效果。',
    documents: '文件',
    documentsHint: '圖表和示意圖會在捲動到時逐步繪製出來。',
    plan: '計畫畫布',
    planHint: '新的部件和連線出現時帶有動態效果。',
    reduced: '你的系統要求減少動態效果，因此動畫保持關閉。',
  },
  sessions: {
    title: '登入中的裝置',
    body: '結束你不認得的工作階段。目前這個工作階段不受影響。',
    endOthers: '結束其他工作階段',
    thisOne: '目前使用中',
    started: (when: string) => `登入於 ${when}`,
    end: '結束',
  },
  remove: {
    title: '刪除帳號',
    body: '你擁有的一切都會一併刪除：你是唯一擁有者的工作區，以及其中的所有專案與計畫。請先匯出想保留的內容。',
    button: '刪除帳號',
    modalTitle: '刪除帳號',
    modalDescription: '此操作無法復原。請輸入密碼確認。',
    password: '密碼',
    confirm: '刪除我的帳號',
  },
};
