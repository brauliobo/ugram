export const UGRAM_UX_PRESET_IDS = ['webk', 'swift', 'tdesktop', 'compact', 'touch'] as const;

export type UgramUxPresetId = typeof UGRAM_UX_PRESET_IDS[number];
export type UgramUxDensity = 'compact' | 'balanced' | 'comfortable';
export type UgramUxMotion = 'reduced' | 'balanced' | 'expressive';

export type UgramUxShellPolicy = {
  layout:      'webk' | 'swift' | 'desktop',
  density:     UgramUxDensity,
  sidebarMode: 'overlay' | 'split' | 'wide'
};

export type UgramUxChatListPolicy = {
  rowHeight:      number,
  avatarSize:     number,
  previewLines:   1 | 2,
  pinnedSections: boolean
};

export type UgramUxTimelinePolicy = {
  bubbleRadius:     number,
  groupSpacing:     number,
  serviceAlignment: 'center' | 'inline',
  motion:           UgramUxMotion
};

export type UgramUxComposerPolicy = {
  minHeight:      number,
  actionRail:     'inline' | 'floating',
  attachmentMode: 'menu' | 'rail',
  sendButton:     'telegram' | 'desktop'
};

export type UgramUxMessageChromePolicy = {
  reactions:       'minimal' | 'inline' | 'expanded',
  tails:           boolean,
  statusPlacement: 'inside' | 'outside'
};

export type UgramUxMenuPolicy = {
  itemHeight: number,
  radius:     number,
  style:      'webk' | 'swift' | 'desktop'
};

export type UgramUxPolicy = {
  shell:         UgramUxShellPolicy,
  chatList:      UgramUxChatListPolicy,
  timeline:      UgramUxTimelinePolicy,
  composer:      UgramUxComposerPolicy,
  messageChrome: UgramUxMessageChromePolicy,
  menu:          UgramUxMenuPolicy
};

export type UgramUxCssVariables = {
  '--ugram-ux-chat-list-row-height': string,
  '--ugram-ux-chat-list-avatar-size': string,
  '--ugram-ux-composer-min-height':   string,
  '--ugram-ux-density-scale':         string,
  '--ugram-ux-menu-item-height':      string,
  '--ugram-ux-menu-radius':           string,
  '--ugram-ux-message-radius':        string,
  '--ugram-ux-message-spacing':        string,
  '--ugram-ux-touch-target':           string,
  '--ugram-ux-shell-titlebar-height'?: string,
  '--ugram-ux-shell-toolbar-height'?:  string,
  '--ugram-ux-shell-folder-rail-width'?: string,
  '--ugram-ux-shell-pane-radius'?:     string,
  '--ugram-ux-shell-reading-width'?:   string,
  '--ugram-ux-shell-font-family'?:     string,
  '--ugram-ux-shell-background'?:      string,
  '--ugram-ux-shell-sidebar-surface'?: string,
  '--ugram-ux-shell-detail-surface'?:  string,
  '--ugram-ux-shell-divider'?:         string,
  '--ugram-ux-shell-hover-surface'?:   string,
  '--ugram-ux-shell-selected-surface'?: string
};

export type UgramUxPreset = {
  id:          UgramUxPresetId,
  label:       string,
  description: string,
  policy:      UgramUxPolicy,
  css:         UgramUxCssVariables
};

export type UgramUxSettingsLike = {
  appearance?: {
    localVisualExtras?: boolean,
    streamerMode?:      boolean,
    uxPreset?:          UgramUxPresetId
  },
  ux?: {
    density?:  UgramUxDensity,
    motion?:   UgramUxMotion,
    preset?:   UgramUxPresetId,
    presetId?: UgramUxPresetId
  }
};

export type UgramUxApplyResult = {
  preset: UgramUxPreset,
  policy: UgramUxPolicy
};
