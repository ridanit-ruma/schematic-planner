import type { ReactNode } from 'react';

import type { Messages } from '../en';

export const account: Messages['account'] = {
  storage: {
    documentTitle: '저장 공간',
    intro:
      '소유한 워크스페이스의 모든 것이 여기에서 집계됩니다. 플랜과 그 버전·기록, 그 안의 사진과 파일이 누가 넣었든 포함됩니다. 플랜을 영구 삭제하면 그만큼 비워집니다.',
    used: (used: string, limit: string) => `${limit} 중 ${used} 사용`,
    nearlyFull: '거의 다 찼습니다. 한도를 넘는 업로드는 거부됩니다.',
    empty: {
      title: '아직 저장된 파일이 없습니다',
      body: '사진이나 파일을 플랜이나 노드에 끌어다 놓으면 여기에 보관됩니다.',
    },
    columns: {
      file: '파일',
      plan: '플랜',
      size: '크기',
      added: '추가',
      actions: '작업',
      workspace: '워크스페이스',
      plans: '플랜',
      history: '버전·기록',
      files: '파일',
    },
    tier: (name: string) => `${name} 등급`,
    workspacesTitle: '워크스페이스별',
    filesTitle: '파일',
    inTrash: (title: string) => `${title} (휴지통)`,
    remove: '삭제',
    removeNote:
      '파일을 삭제하면 바로 공간이 비워집니다. 플랜에서 그 파일을 보여 주던 자리에는 깨진 사진이나 링크가 남습니다.',
  },
  layout: {
    title: '계정',
    tabAccount: '계정',
    tabKeys: 'MCP 키',
    tabStorage: '저장 공간',
  },
  documentTitle: '계정',
  client: {
    unknown: '알 수 없는 클라이언트',
    unknownBrowser: '알 수 없는 브라우저',
    unknownPlatform: '알 수 없는 플랫폼',
    on: (browser: string, platform: string) => `${platform}의 ${browser}`,
  },
  picture: {
    title: '프로필 사진',
    body: '멤버 목록, 플랜 기록, 캔버스 위의 커서 등 내가 등장하는 모든 곳에 표시됩니다.',
    add: '사진 추가',
    replace: '변경',
    modalTitle: '프로필 사진',
  },
  avatarEditor: {
    unreadable: '이미지로 읽을 수 없는 파일입니다.',
    zoom: '확대',
    hint: (size: number) =>
      `사진을 드래그해 위치를 맞추세요. ${size}×${size} 정사각형으로 저장됩니다.`,
    saving: '저장 중…',
    save: '사진 저장',
  },
  name: {
    title: '이름',
    emailNote: (email: ReactNode) => (
      <>
        워크스페이스를 함께 쓰는 사람들에게 보이는 이름입니다. 이메일 주소는 {email}입니다. 이메일을
        바꾸려면 메일 발송 기능이 필요한데, 아직 만들어지지 않았습니다.
      </>
    ),
    label: '표시 이름',
  },
  password: {
    title: '비밀번호',
    body: '비밀번호를 바꾸면 이 세션을 제외한 모든 세션에서 로그아웃됩니다. 유출이 의심될 때 비밀번호를 바꾸는 이유가 바로 이것입니다.',
    current: '현재 비밀번호',
    new: '새 비밀번호',
    newHint: '10자 이상 입력하세요.',
    changed: '비밀번호를 변경했습니다',
    change: '비밀번호 변경',
  },
  motion: {
    title: '움직임',
    all: '애니메이션',
    allHint: 'Schematic Planner 전체의 움직임입니다.',
    documents: '문서',
    documentsHint: '차트와 다이어그램이 스크롤해서 닿으면 그려지며 나타납니다.',
    plan: '플랜 캔버스',
    planHint: '새 부분과 선이 움직이며 나타납니다.',
    reduced: '시스템에서 동작 줄이기를 요청하고 있어 애니메이션은 꺼진 상태로 유지됩니다.',
  },
  sessions: {
    title: '로그인된 기기',
    body: '모르는 세션이 있으면 종료하세요. 지금 사용 중인 세션은 유지됩니다.',
    endOthers: '다른 세션 모두 종료',
    thisOne: '현재 세션',
    started: (when: string) => `${when} 로그인`,
    end: '종료',
  },
  remove: {
    title: '계정 삭제',
    body: '내가 소유한 모든 것이 함께 삭제됩니다. 내가 유일한 소유자인 워크스페이스와, 그 안의 모든 프로젝트와 플랜도 포함됩니다. 남겨 둘 것이 있다면 먼저 내보내세요.',
    button: '계정 삭제',
    modalTitle: '계정 삭제',
    modalDescription: '되돌릴 수 없습니다. 비밀번호를 입력해 확인하세요.',
    password: '비밀번호',
    confirm: '계정 삭제',
  },
};
