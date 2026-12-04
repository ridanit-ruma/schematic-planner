import type { ReactNode } from 'react';

export const account = {
  storage: {
    documentTitle: 'Storage',
    intro:
      'Everything in the workspaces you own counts here: the plans, their versions and history, and the pictures and files in them, whoever added them. Deleting a plan for good frees what it took.',
    used: (used: string, limit: string) => `${used} of ${limit} used`,
    nearlyFull: 'Nearly full. Uploads that would pass the limit are refused.',
    empty: {
      title: 'Nothing stored yet',
      body: 'Drop a picture or a file onto a plan, or into a node, and it is kept here.',
    },
    columns: {
      file: 'File',
      plan: 'Plan',
      size: 'Size',
      added: 'Added',
      actions: 'Actions',
      workspace: 'Workspace',
      plans: 'Plans',
      history: 'Versions and history',
      files: 'Files',
    },
    tier: (name: string) => `${name} tier`,
    workspacesTitle: 'By workspace',
    filesTitle: 'Files',
    inTrash: (title: string) => `${title} (in the trash)`,
    remove: 'Delete',
    removeNote:
      'Deleting a file frees its space at once. Where a plan still shows it, a broken picture or link is left behind.',
  },
  layout: {
    title: 'Account',
    tabAccount: 'Account',
    tabKeys: 'MCP keys',
    tabStorage: 'Storage',
  },
  documentTitle: 'Account',
  client: {
    unknown: 'Unknown client',
    unknownBrowser: 'Unknown browser',
    unknownPlatform: 'unknown platform',
    on: (browser: string, platform: string) => `${browser} on ${platform}`,
  },
  picture: {
    title: 'Picture',
    body: 'Shown wherever you appear — a member list, the history of a plan, your cursor on a canvas.',
    add: 'Add a picture',
    replace: 'Replace',
    modalTitle: 'Your picture',
  },
  avatarEditor: {
    unreadable: 'That file could not be read as an image.',
    zoom: 'Zoom',
    hint: (size: number) => `Drag the picture to move it. It is saved as a ${size}×${size} square.`,
    saving: 'Saving…',
    save: 'Save picture',
  },
  name: {
    title: 'Name',
    emailNote: (email: ReactNode) => (
      <>
        What the people you share a workspace with see. Your email is {email}; changing it needs
        email delivery, which is not built yet.
      </>
    ),
    label: 'Display name',
  },
  password: {
    title: 'Password',
    body: 'Changing it signs out every other session. If you are changing it because you think it leaked, that is the point.',
    current: 'Current password',
    new: 'New password',
    newHint: 'At least 10 characters.',
    changed: 'Password changed',
    change: 'Change password',
  },
  motion: {
    title: 'Motion',
    all: 'Animations',
    allHint: 'Movement across Schematic Planner.',
    documents: 'Documents',
    documentsHint: 'Charts and diagrams draw themselves in as you scroll to them.',
    plan: 'Plan canvas',
    planHint: 'New parts and lines arrive with movement.',
    reduced: 'Your system asks for reduced motion, so animations stay off.',
  },
  sessions: {
    title: 'Where you are signed in',
    body: 'End a session you do not recognise. This one stays.',
    endOthers: 'End the others',
    thisOne: 'this one',
    started: (when: string) => `Started ${when}`,
    end: 'End',
  },
  remove: {
    title: 'Delete your account',
    body: 'Everything you own goes with it: workspaces where you are the only owner, and every project and plan inside them. Export what you want to keep first.',
    button: 'Delete account',
    modalTitle: 'Delete your account',
    modalDescription: 'This cannot be undone. Confirm with your password.',
    password: 'Password',
    confirm: 'Delete my account',
  },
};
