var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import ButtonIcon from '@components/buttonIcon';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import I18n, { i18n } from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import { createAppSettingsContract } from '@lib/appSettingsContract';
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
export function openGroupSetTab(chatId, isEmoji) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b;
        // imported at click time: the panel lives under the chat input, which the sidebar imports
        const [{ default: appSidebarRight }, { AppGroupStickersTab }] = yield Promise.all([
            import('@components/sidebarRight'),
            import('@components/solidJsTabs/tabs')
        ]);
        // the panel stays usable with the tab open, so repeated taps must not stack copies of it.
        // The same tab serves both variants, hence the payload comparison rather than an
        // instance check alone.
        const current = appSidebarRight.getHistory().slice(-1)[0];
        if (current instanceof AppGroupStickersTab &&
            ((_a = current.payload) === null || _a === void 0 ? void 0 : _a.chatId) === chatId &&
            !!((_b = current.payload) === null || _b === void 0 ? void 0 : _b.isEmoji) === isEmoji) {
            appSidebarRight.toggleSidebar(true);
            return;
        }
        appSidebarRight.createTab(AppGroupStickersTab).open({ chatId, isEmoji });
        appSidebarRight.toggleSidebar(true);
    });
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
