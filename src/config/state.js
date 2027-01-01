import { IS_MOBILE } from '@environment/userAgent';
import App from '@config/app';
import { getAccentPresetsForBase } from '@config/themePresets';
import { BaseThemeKind } from '@backend/model/kinds.js';
// Factory tinted ("Dark") collapses onto the first base-color preset (blue) so the accent picker
// can omit a separate "default" swatch — resetting to factory now reaches the same state the user
// gets by tapping the blue circle.
const TINTED_DEFAULT_PRESET = getAccentPresetsForBase(BaseThemeKind.TINTED)[0];
const STATE_VERSION = App.version;
const BUILD = App.build;
// const BACKGROUND_DAY_MOBILE: Background = {
//   blur: false,
//   slug: '',
//   color: '#dbddbb,#6ba587,#d5d88d,#88b884',
//   highlightingColor: 'hsla(86.4, 43.846153%, 45.117647%, .4)',
//   intensity: 0,
//   id: '1'
// };
// const BACKGROUND_NIGHT_MOBILE: Background = {
//   blur: false,
//   slug: '',
//   color: '#0f0f0f',
//   highlightingColor: 'hsla(0, 0%, 3.82353%, 0.4)',
//   intensity: 0,
//   id: '-1'
// };
export const DEFAULT_THEME = {
    _: 'theme',
    access_hash: '',
    id: '',
    settings: [{
            _: 'themeSettings',
            pFlags: {},
            base_theme: { _: 'baseThemeClassic' },
            accent_color: 0x3390ec,
            message_colors: [0x5CA853],
            wallpaper: {
                _: 'wallPaper',
                pFlags: {
                    default: true,
                    pattern: true
                },
                access_hash: '',
                document: undefined,
                id: '',
                slug: 'pattern',
                settings: {
                    _: 'wallPaperSettings',
                    pFlags: {},
                    intensity: 50,
                    background_color: 0xdbddbb,
                    second_background_color: 0x6ba587,
                    third_background_color: 0xd5d88d,
                    fourth_background_color: 0x88b884
                }
            }
        }, {
            _: 'themeSettings',
            pFlags: {},
            base_theme: { _: 'baseThemeNight' },
            accent_color: 0x8774E1,
            message_colors: [0x8774E1],
            wallpaper: {
                _: 'wallPaper',
                pFlags: {
                    default: true,
                    pattern: true,
                    dark: true
                },
                access_hash: '',
                document: undefined,
                id: '',
                slug: 'pattern',
                settings: {
                    _: 'wallPaperSettings',
                    pFlags: {},
                    intensity: -50,
                    background_color: 0xfec496,
                    second_background_color: 0xdd6cb9,
                    third_background_color: 0x962fbf,
                    fourth_background_color: 0x4f5bd5
                }
            }
        }, {
            _: 'themeSettings',
            pFlags: {},
            base_theme: { _: 'baseThemeTinted' },
            // accent + wallpaper aligned with iOS Dark Blue ("nightAccent"). See submodules/Telegram-iOS/
            // submodules/TelegramPresentationData/Sources/DefaultDarkTintedPresentationTheme.swift —
            // the home wallpaper is the `.blue` baseColor variant from `colorWallpaper` (line 13-14):
            //   case .blue: return (.variant7, 40, [0x1e3557, 0x182036, 0x1c4352, 0x16263a])
            // accent + bubble gradient come from the blue base-color preset so factory state matches what
            // the accent picker offers as its first swatch (the "default" swatch is hidden on tinted).
            accent_color: TINTED_DEFAULT_PRESET.accent_color,
            message_colors: TINTED_DEFAULT_PRESET.message_colors,
            wallpaper: {
                _: 'wallPaper',
                pFlags: {
                    default: true,
                    pattern: true,
                    dark: true
                },
                access_hash: '',
                document: undefined,
                id: '',
                slug: 'pattern',
                settings: {
                    _: 'wallPaperSettings',
                    pFlags: {},
                    // iOS stores intensity 40 (positive) for these dark wallpapers. tweb's pattern renderer
                    // expects the dark-pattern sign convention: dark wallpapers carry negative intensity, abs
                    // value used as the pattern overlay opacity. So we flip iOS' 40 to -40.
                    intensity: -40,
                    background_color: 0x1e3557,
                    second_background_color: 0x182036,
                    third_background_color: 0x1c4352,
                    fourth_background_color: 0x16263a
                }
            }
        }, {
            _: 'themeSettings',
            pFlags: {},
            base_theme: { _: 'baseThemeDay' },
            accent_color: 0x2D7ED5,
            message_colors: [0x2D7ED5],
            wallpaper: {
                _: 'wallPaper',
                pFlags: {
                    default: true,
                    pattern: true
                },
                access_hash: '',
                document: undefined,
                id: '',
                slug: 'pattern',
                settings: {
                    _: 'wallPaperSettings',
                    pFlags: {},
                    intensity: 50,
                    background_color: 0xb1e0fa,
                    second_background_color: 0x82b0d8,
                    third_background_color: 0xa0d8e8,
                    fourth_background_color: 0xe5f0f8
                }
            }
        }],
    slug: '',
    title: '',
    emoticon: '🏠',
    pFlags: { default: true }
};
// Per-base highlighting colors used when nothing has been computed from a wallpaper yet.
// Stored on every settings entry so that switching the active base theme keeps highlights coherent
// (mirrors how iOS persists a per-base TelegramThemeSettings array).
const DEFAULT_HIGHLIGHTING_COLORS = {
    baseThemeClassic: 'hsla(86.4, 43.846153%, 45.117647%, .4)',
    baseThemeNight: 'hsla(299.142857, 44.166666%, 37.470588%, .4)',
    baseThemeTinted: 'hsla(258.461538, 50%, 65.490196%, .4)',
    baseThemeDay: 'hsla(210, 67.741935%, 50.588235%, .4)'
};
const makeDefaultAppTheme = (name) => {
    return Object.assign(Object.assign({}, DEFAULT_THEME), { name, settings: DEFAULT_THEME.settings.map((s) => {
            var _a;
            return (Object.assign(Object.assign({}, s), { highlightingColor: (_a = DEFAULT_HIGHLIGHTING_COLORS[s.base_theme._]) !== null && _a !== void 0 ? _a : '' }));
        }) });
};
export const SETTINGS_INIT = {
    messagesTextSize: 15,
    defaultInterfaceScale: true,
    interfaceScale: 100,
    fontFamily: 'default',
    systemAccentColor: false,
    distanceUnit: 'kilometers',
    sendShortcut: 'enter',
    autoDownload: {
        photo: {
            contacts: true,
            private: true,
            groups: true,
            channels: true
        },
        video: {
            contacts: true,
            private: true,
            groups: true,
            channels: true
        },
        file: {
            contacts: true,
            private: true,
            groups: true,
            channels: true
        }
    },
    autoDownloadNew: {
        _: 'autoDownloadSettings',
        file_size_max: 3145728,
        pFlags: {
            video_preload_large: true,
            audio_preload_next: true
        },
        photo_size_max: 1048576,
        video_size_max: 15728640,
        video_upload_maxbitrate: 100,
        small_queue_active_operations_max: 0,
        large_queue_active_operations_max: 0
    },
    stickers: {
        suggest: 'all',
        dynamicPackOrder: true,
        loop: true,
        hiddenGroupSets: {},
        hiddenGroupEmojiSets: {}
    },
    emoji: {
        suggest: true,
        big: true
    },
    themes: [
        makeDefaultAppTheme('day'),
        makeDefaultAppTheme('night'),
        makeDefaultAppTheme('tinted'),
        makeDefaultAppTheme('light')
    ],
    theme: 'system',
    lastThemeNames: {
        dark: 'night',
        light: 'day'
    },
    notifications: {
        sound: false,
        push: true,
        desktop: true,
        sentMessageSound: true,
        suggested: false,
        volume: 0.5
    },
    timeFormat: 'system',
    timeFormatSystemVersion: 1,
    liteMode: {
        all: false,
        animations: false,
        avatar_animations: false,
        blur: false,
        chat: false,
        chat_background: false,
        chat_spoilers: false,
        effects: false,
        effects_premiumstickers: false,
        effects_reactions: false,
        effects_emoji: false,
        emoji: false,
        emoji_appear: false,
        emoji_messages: false,
        emoji_panel: false,
        gif: false,
        stickers: false,
        stickers_chat: false,
        stickers_panel: false,
        video: false
    },
    savedAsForum: false,
    notifyAllAccounts: true,
    tabsInSidebar: false,
    playbackParams: {
        volume: 1,
        boost: 0,
        muted: false,
        playbackRate: 1,
        playbackRates: {
            voice: 1,
            video: 1,
            audio: 1
        },
        loop: false,
        round: false
    },
    chatContextMenuHintWasShown: false,
    seenTooltips: {
        storySound: false,
        noForwards: false,
        sidebarResize: false,
        guestBotPrivacy: 0
    },
    translations: {
        peers: {},
        enabledPeers: {},
        enabled: true,
        showInMenu: true,
        doNotTranslate: []
    },
    passcode: {
        enabled: false,
        autoLockTimeoutMins: 0,
        lockShortcutEnabled: false,
        lockShortcut: ['Alt'],
        canAttemptAgainOn: null
    },
    instantView: {
        scale: 1
    },
    cacheTTL: 86400 * 7, // 1 week
    cacheSize: 0, // Auto
    showArchiveInChatList: true,
    showPeerIds: true,
    mediaEditor: {
        colorByBrush: {}
    },
    callDevices: {
        speakerId: '',
        speakerVolume: 1,
        microphoneId: '',
        cameraId: '',
        micVolume: 1,
        noiseSuppression: true
    },
    recordingMediaType: 'voice',
    qrCode: {
        selectedThemeId: ''
    },
    ugram: {
        ghostMode: {
            hideReadReceipts: false,
            hideStories: false,
            hideTyping: false,
            hideOnline: false
        },
        history: {
            keepDeletedMessages: true,
            keepEditHistory: true,
            retentionDays: 90
        },
        filters: {
            enabled: false,
            rules: []
        },
        appearance: {
            streamerMode: false,
            localVisualExtras: false
        },
        messageTools: {
            forwardMode: 'default',
            translationProvider: 'telegram'
        },
        ux: {
            preset: 'swift',
            messagesTextSizeCalibrated: false,
            density: 'balanced',
            motion: 'balanced'
        }
    }
};
export const STATE_INIT = {
    allDialogsLoaded: {},
    pinnedOrders: {},
    communityDialogs: {},
    joinedCommunityIds: null,
    botCommands: {},
    // contactsList: [],
    contactsListCachedTime: 0,
    updates: {},
    secretChatTransport: {
        chats: [],
        queue: {
            requestedMaxQts: 0,
            acknowledgedMaxQts: 0,
            lastResultCount: 0
        }
    },
    filtersArr: [],
    maxSeenMsgId: 0,
    stateCreatedTime: Date.now(),
    recentEmoji: [],
    recentCustomEmoji: [],
    emojiVariants: {},
    topPeersCache: {},
    recentSearch: [],
    version: STATE_VERSION,
    build: BUILD,
    authState: {
        _: IS_MOBILE ? 'authStateSignIn' : 'authStateSignQr'
    },
    hiddenPinnedMessages: {},
    hideChatJoinRequests: {},
    botConnectionReviews: [],
    // stateId: nextRandomUint(32),
    notifySettings: {},
    confirmedWebViews: [],
    hiddenSimilarChannels: [],
    appConfig: {},
    accountThemes: {},
    birthdayContactsDismissedDayKey: undefined,
    dontShowPaidMessageWarningFor: [],
    accountContentSettings: {},
    unconfirmedAuthorizations: []
};
export const COMMON_STATE_INIT = {
    settings: SETTINGS_INIT
};
