import { FOLDER_ID_ALL } from '@appManagers/constants';
import assumeType from '@helpers/assumeType';
import extractEmojiFromFilterTitle from '@components/sidebarLeft/foldersSidebarContent/extractEmojiFromFilterTitle';
import I18n from '@lib/langPack';

const EMOTICON_TO_ICON = {
    '🤖': 'bot_filled',
    '👥': 'group_filled',
    '👤': 'person',
    '📢': 'channel_filled',
    '💬': 'round_chats_filled',
    '✅': 'messageunread',
    '⭐': 'star_filled',
    '🌟': 'star_filled',
    '👑': 'crown',
    '🔒': 'lock',
    '🎵': 'music',
    '🔔': 'mute'
};

function normalizeFolderEmoticon(emoticon) {
    if(typeof emoticon !== 'string') {
        return '';
    }
    const trimmed = emoticon.trim();
    if(!trimmed) {
        return '';
    }
    // Upgrade monochrome text heart/similar to color emoji presentation
    if(trimmed === '❤') {
        return '❤️';
    }
    return trimmed;
}

function getEmoticonIconName(emoticon) {
    if(!emoticon) {
        return undefined;
    }
    const stripped = emoticon.replace(/\uFE0F/g, '');
    return EMOTICON_TO_ICON[emoticon] || EMOTICON_TO_ICON[stripped];
}

export function getFolderTitle(filter) {
    var _a;
    let cleanTitle;
    const titleRest = filter.id === FOLDER_ID_ALL ? {
        name: I18n.format('FilterAllChats', true)
    } : {
        title: (cleanTitle = extractEmojiFromFilterTitle(filter.title)).text
    };
    const serverEmoticon = filter.id === FOLDER_ID_ALL ? '' : normalizeFolderEmoticon(filter?.emoticon);
    const mappedEmoticonIcon = getEmoticonIconName(serverEmoticon);
    const fallbackEmojiIcon = !cleanTitle?.docId && !cleanTitle?.emoji && serverEmoticon && !mappedEmoticonIcon
        ? serverEmoticon
        : undefined;
    const iconRest = {
        iconDocId: cleanTitle === null || cleanTitle === void 0 ? void 0 : cleanTitle.docId,
        emojiIcon: (cleanTitle === null || cleanTitle === void 0 ? void 0 : cleanTitle.emoji) || fallbackEmojiIcon
    };
    return Object.assign(
        Object.assign(
            Object.assign({ icon: getIconForFilter(filter) }, titleRest),
            iconRest
        ),
        { dontAnimate: !!((_a = filter === null || filter === void 0 ? void 0 : filter.pFlags) === null || _a === void 0 ? void 0 : _a.title_noanimate) }
    );
}

export function getIconForFilter(filter) {
    if(filter.id === FOLDER_ID_ALL) {
        return 'round_chats_filled';
    }
    assumeType(filter);
    const serverEmoticon = normalizeFolderEmoticon(filter?.emoticon);
    const emoticonIcon = getEmoticonIconName(serverEmoticon);
    if(emoticonIcon) {
        return emoticonIcon;
    }
    const flags = filter?.pFlags || {};
    if(flags.exclude_read && !flags.exclude_muted) {
        return 'messageunread';
    }
    const matchedIcons = [];
    if(flags.contacts) {
        matchedIcons.push('person');
    }
    if(flags.bots) {
        matchedIcons.push('bot_filled');
    }
    if(flags.broadcasts) {
        matchedIcons.push('channel_filled');
    }
    if(flags.groups) {
        matchedIcons.push('group_filled');
    }
    if(flags.non_contacts) {
        matchedIcons.push('noncontacts');
    }
    if(matchedIcons.length === 1) {
        return matchedIcons[0];
    }
    if(flags.contacts && flags.non_contacts && !flags.groups && !flags.broadcasts && !flags.bots) {
        return 'person';
    }
    return 'folder';
}
