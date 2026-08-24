import { FOLDER_ID_ALL } from '@appManagers/constants';
import assumeType from '@helpers/assumeType';
import extractEmojiFromFilterTitle from '@components/sidebarLeft/foldersSidebarContent/extractEmojiFromFilterTitle';
import I18n from '@lib/langPack';
export function getFolderTitle(filter) {
    var _a;
    let cleanTitle;
    const titleRest = filter.id === FOLDER_ID_ALL ? {
        name: I18n.format('FilterAllChats', true)
    } : {
        title: (cleanTitle = extractEmojiFromFilterTitle(filter.title)).text
    };
    const iconRest = {
        iconDocId: cleanTitle === null || cleanTitle === void 0 ? void 0 : cleanTitle.docId,
        emojiIcon: cleanTitle === null || cleanTitle === void 0 ? void 0 : cleanTitle.emoji
    };
    return Object.assign(Object.assign(Object.assign({ icon: getIconForFilter(filter) }, titleRest), iconRest), { dontAnimate: !!((_a = filter === null || filter === void 0 ? void 0 : filter.pFlags) === null || _a === void 0 ? void 0 : _a.title_noanimate) });
}
export function getIconForFilter(filter) {
    if (filter.id === FOLDER_ID_ALL)
        return 'round_chats_filled';
    const matchedIcons = [];
    assumeType(filter);
    if (filter.pFlags.contacts)
        matchedIcons.push('person');
    if (filter.pFlags.bots)
        matchedIcons.push('bot_filled');
    if (filter.pFlags.broadcasts)
        matchedIcons.push('channel_filled');
    if (filter.pFlags.groups)
        matchedIcons.push('group_filled');
    if (filter.pFlags.non_contacts)
        matchedIcons.push('noncontacts');
    if (matchedIcons.length === 1)
        return matchedIcons[0];
    return 'folder';
}
