import ButtonIcon from '@components/buttonIcon';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import I18n, { i18n } from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import { createAppSettingsContract } from '@lib/appSettingsContract';
import {getAppSidebarRight} from '@components/sidebarRight/getAppSidebarRight';
const hiddenKey = (isEmoji) => isEmoji ? 'hiddenGroupEmojiSets' : 'hiddenGroupSets';
const appSettings = createAppSettingsContract();
/** Whether the user collapsed the set the group currently offers in this chat. */
export function isGroupSetHidden(chatId, set, isEmoji) {
    var _a;
    return ((_a = appSettings.getSnapshot().stickers[hiddenKey(isEmoji)]) === null || _a === void 0 ? void 0 : _a['' + chatId]) === '' + set.id;
}
/** Keyed by set, so a group swapping packs brings the section back on its own. */
export function setGroupSetHidden(chatId, set, isEmoji, hidden) {
    // the store merges objects rather than replacing them, so un-hiding has to write the key
    // as undefined — handing it a smaller object would leave the old entry in place
    appSettings.set('stickers', hiddenKey(isEmoji), {
        ['' + chatId]: hidden ? '' + set.id : undefined
    });
}
/** The set's own title, or the section name while the group offers nothing yet. */
export function getGroupSetTitle(set, isEmoji) {
    return set ?
        wrapEmojiText(set.title) :
        i18n(isEmoji ? 'GroupEmojiPack' : 'GroupStickers');
}
/** Takes an admin from the panel straight to the screen that configures the group's set. */
export async function openGroupSetTab(chatId, isEmoji) {
    // imported at click time: the panel lives under the chat input, which the sidebar imports
    const [appSidebarRight, {openGroupStickersTab}] = await Promise.all([
        getAppSidebarRight(),
        import('@components/vueTabs/groupStickersNavigation')
    ]);
    openGroupStickersTab(appSidebarRight, chatId, isEmoji);
}
/**
 * The button tdesktop puts in the section header: an admin is taken to the setup screen,
 * everyone else collapses the section to the bottom of the panel (or brings it back).
 */
export function createGroupSetHeaderButton(options) {
    const { canEdit, hidden } = options;
    const button = ButtonIcon(canEdit ? 'settings' : (hidden ? 'add' : 'hide'), { noRipple: true });
    button.setAttribute('aria-label', I18n.format(canEdit ?
        (options.isEmoji ? 'GroupEmojiPack' : 'GroupStickers') :
        (hidden ? 'Show' : 'Hide'), true));
    attachClickEvent(button, (event) => {
        event.stopPropagation();
        options.onClick();
    });
    return button;
}
