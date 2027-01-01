import {DIALOG_LIST_AVATAR_SIZE, DIALOG_LIST_ROW_HEIGHT} from '@config/dialogList';
import {getShellCssVariables} from './shellGeometry';

export const UGRAM_UX_PRESET_IDS = ['webk', 'swift', 'tdesktop', 'compact', 'touch'];
export const DEFAULT_UGRAM_UX_PRESET_ID = 'swift';
export const UGRAM_UX_PRESETS = {
    webk: {
        id: 'webk',
        label: 'Web K',
        description: 'Baseline Web K rhythm with Ugram hooks exposed.',
        policy: {
            shell: {
                layout: 'webk',
                density: 'balanced',
                sidebarMode: 'split'
            },
            chatList: {
                rowHeight: 72,
                avatarSize: 54,
                previewLines: 2,
                pinnedSections: true
            },
            timeline: {
                bubbleRadius: 16,
                groupSpacing: 6,
                serviceAlignment: 'center',
                motion: 'balanced'
            },
            composer: {
                minHeight: 54,
                actionRail: 'inline',
                attachmentMode: 'menu',
                sendButton: 'telegram'
            },
            messageChrome: {
                reactions: 'inline',
                tails: true,
                statusPlacement: 'inside'
            },
            menu: {
                itemHeight: 48,
                radius: 12,
                style: 'webk'
            }
        },
        css: {
            '--ugram-ux-chat-list-row-height': '68px',
            '--ugram-ux-chat-list-avatar-size': '54px',
            '--ugram-ux-composer-min-height': '54px',
            '--ugram-ux-density-scale': '1',
            '--ugram-ux-menu-item-height': '48px',
            '--ugram-ux-menu-radius': '12px',
            '--ugram-ux-message-radius': '16px',
            '--ugram-ux-message-spacing': '6px',
            '--ugram-ux-touch-target': '44px'
        }
    },
    swift: {
        id: 'swift',
        label: 'Swift',
        description: 'Calm macOS presentation with connected panes and native desktop rhythm.',
        policy: {
            shell: {
                layout: 'swift',
                density: 'balanced',
                sidebarMode: 'split'
            },
            chatList: {
                rowHeight: DIALOG_LIST_ROW_HEIGHT,
                avatarSize: DIALOG_LIST_AVATAR_SIZE,
                previewLines: 2,
                pinnedSections: true
            },
            timeline: {
                bubbleRadius: 16,
                groupSpacing: 6,
                serviceAlignment: 'center',
                motion: 'balanced'
            },
            composer: {
                minHeight: 52,
                actionRail: 'inline',
                attachmentMode: 'menu',
                sendButton: 'telegram'
            },
            messageChrome: {
                reactions: 'inline',
                tails: true,
                statusPlacement: 'inside'
            },
            menu: {
                itemHeight: 44,
                radius: 10,
                style: 'swift'
            }
        },
        css: {
            ...getShellCssVariables(),
            '--ugram-ux-chat-list-row-height': `${DIALOG_LIST_ROW_HEIGHT}px`,
            '--ugram-ux-chat-list-avatar-size': `${DIALOG_LIST_AVATAR_SIZE}px`,
            '--ugram-ux-composer-min-height': '52px',
            '--ugram-ux-density-scale': '1',
            '--ugram-ux-menu-item-height': '44px',
            '--ugram-ux-menu-radius': '10px',
            '--ugram-ux-message-radius': '16px',
            '--ugram-ux-message-spacing': '6px',
            '--ugram-ux-touch-target': '44px',
            '--ugram-ux-shell-reading-width': '696px',
            '--ugram-ux-shell-font-family': '-apple-system, BlinkMacSystemFont, "Roboto", "Segoe UI", Oxygen-Sans, Ubuntu, Cantarell, "Helvetica Neue", sans-serif',
            '--ugram-ux-shell-background': 'var(--background-color)',
            '--ugram-ux-shell-sidebar-surface': 'var(--surface-color)',
            '--ugram-ux-shell-detail-surface': 'var(--background-color)',
            '--ugram-ux-shell-divider': 'var(--border-color)',
            '--ugram-ux-shell-hover-surface': 'rgba(var(--primary-color-rgb), .08)',
            '--ugram-ux-shell-selected-surface': 'rgba(var(--primary-color-rgb), .14)'
        }
    },
    tdesktop: {
        id: 'tdesktop',
        label: 'TDesktop',
        description: 'Desktop-forward layout with denser chrome and explicit controls.',
        policy: {
            shell: {
                layout: 'desktop',
                density: 'compact',
                sidebarMode: 'wide'
            },
            chatList: {
                rowHeight: DIALOG_LIST_ROW_HEIGHT,
                avatarSize: DIALOG_LIST_AVATAR_SIZE,
                previewLines: 2,
                pinnedSections: true
            },
            timeline: {
                bubbleRadius: 12,
                groupSpacing: 4,
                serviceAlignment: 'inline',
                motion: 'balanced'
            },
            composer: {
                minHeight: 50,
                actionRail: 'inline',
                attachmentMode: 'rail',
                sendButton: 'desktop'
            },
            messageChrome: {
                reactions: 'expanded',
                tails: false,
                statusPlacement: 'outside'
            },
            menu: {
                itemHeight: 42,
                radius: 8,
                style: 'desktop'
            }
        },
        css: {
            '--ugram-ux-chat-list-row-height': `${DIALOG_LIST_ROW_HEIGHT}px`,
            '--ugram-ux-chat-list-avatar-size': `${DIALOG_LIST_AVATAR_SIZE}px`,
            '--ugram-ux-composer-min-height': '50px',
            '--ugram-ux-density-scale': '0.92',
            '--ugram-ux-menu-item-height': '42px',
            '--ugram-ux-menu-radius': '8px',
            '--ugram-ux-message-radius': '12px',
            '--ugram-ux-message-spacing': '4px',
            '--ugram-ux-touch-target': '40px'
        }
    },
    compact: {
        id: 'compact',
        label: 'Compact',
        description: 'Space-saving preset for smaller windows and dense multitasking.',
        policy: {
            shell: {
                layout: 'swift',
                density: 'compact',
                sidebarMode: 'split'
            },
            chatList: {
                rowHeight: 58,
                avatarSize: 42,
                previewLines: 1,
                pinnedSections: false
            },
            timeline: {
                bubbleRadius: 12,
                groupSpacing: 3,
                serviceAlignment: 'inline',
                motion: 'reduced'
            },
            composer: {
                minHeight: 46,
                actionRail: 'inline',
                attachmentMode: 'menu',
                sendButton: 'desktop'
            },
            messageChrome: {
                reactions: 'minimal',
                tails: false,
                statusPlacement: 'inside'
            },
            menu: {
                itemHeight: 40,
                radius: 8,
                style: 'desktop'
            }
        },
        css: {
            '--ugram-ux-chat-list-row-height': '58px',
            '--ugram-ux-chat-list-avatar-size': '42px',
            '--ugram-ux-composer-min-height': '46px',
            '--ugram-ux-density-scale': '0.86',
            '--ugram-ux-menu-item-height': '40px',
            '--ugram-ux-menu-radius': '8px',
            '--ugram-ux-message-radius': '12px',
            '--ugram-ux-message-spacing': '3px',
            '--ugram-ux-touch-target': '38px'
        }
    },
    touch: {
        id: 'touch',
        label: 'Touch',
        description: 'Comfortable hit targets for tablet, PWA, and thumb-first usage.',
        policy: {
            shell: {
                layout: 'swift',
                density: 'comfortable',
                sidebarMode: 'overlay'
            },
            chatList: {
                rowHeight: 82,
                avatarSize: 60,
                previewLines: 2,
                pinnedSections: true
            },
            timeline: {
                bubbleRadius: 20,
                groupSpacing: 10,
                serviceAlignment: 'center',
                motion: 'expressive'
            },
            composer: {
                minHeight: 62,
                actionRail: 'floating',
                attachmentMode: 'menu',
                sendButton: 'telegram'
            },
            messageChrome: {
                reactions: 'expanded',
                tails: true,
                statusPlacement: 'inside'
            },
            menu: {
                itemHeight: 56,
                radius: 16,
                style: 'swift'
            }
        },
        css: {
            '--ugram-ux-chat-list-row-height': '82px',
            '--ugram-ux-chat-list-avatar-size': '60px',
            '--ugram-ux-composer-min-height': '62px',
            '--ugram-ux-density-scale': '1.08',
            '--ugram-ux-menu-item-height': '56px',
            '--ugram-ux-menu-radius': '16px',
            '--ugram-ux-message-radius': '20px',
            '--ugram-ux-message-spacing': '10px',
            '--ugram-ux-touch-target': '52px'
        }
    }
};

export function getUgramUxPresetId(settings) {
  const requested = settings?.ux?.presetId ?? settings?.ux?.preset ?? settings?.appearance?.uxPreset;
  return UGRAM_UX_PRESET_IDS.includes(requested) ? requested : DEFAULT_UGRAM_UX_PRESET_ID;
}

export function getUgramUxPreset(settings) {
  return UGRAM_UX_PRESETS[getUgramUxPresetId(settings)];
}
