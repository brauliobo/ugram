import {makeDefaultAppTheme} from './themes';

export const SETTINGS_INIT = {
    messagesTextSize: 15,
    defaultInterfaceScale: true,
    interfaceScale: 100,
    fontFamily: 'default',
    systemAccentColor: false,
    distanceUnit: 'kilometers',
    sendShortcut: 'enter',
    autoSaveToDownloads: {},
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
        pinnedMessages: false,
        contactJoined: false,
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

export default Object.freeze({defaults: () => SETTINGS_INIT});
