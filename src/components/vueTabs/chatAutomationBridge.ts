import {AppAddMembersTab, type AppAddMembersExtraCategory} from '@components/solidJsTabs/tabs';
import type SidebarSlider from '@components/slider';
import appDialogsManager from '@lib/appDialogsManager';
import appImManager from '@lib/appImManager';
import createButton from '@components/button';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import cancelEvent from '@helpers/dom/cancelEvent';
import getTextWidth from '@helpers/canvas/getTextWidth';
import {FontFamily, FontWeightBold} from '@config/font';
import type {Middleware} from '@helpers/middleware';
import type {AppManagers} from '@lib/managers';
import type {
  ChatAutomationPickerOptions,
  ChatAutomationPrimitives,
  ChatAutomationRecipientSelection
} from '@components/vueTabs/chatAutomationModel';
import {CHAT_AUTOMATION_RECIPIENT_CATEGORIES} from '@components/vueTabs/chatAutomationModel';

export type ChatAutomationLegacyBridgeTab = {
  slider: SidebarSlider,
  middleware: Middleware,
  managers: AppManagers
};

export type ChatAutomationBotDialogOptions = {
  container: HTMLElement,
  userId: UserId,
  onAdd?: () => void
};

export type ChatAutomationLegacyBridge = ChatAutomationPrimitives & {
  renderBotDialog: (options: ChatAutomationBotDialogOptions) => () => void
};

function toAppCategories(categoryKeys: readonly ChatAutomationPickerOptions['categoryKeys'][number][]) {
  return CHAT_AUTOMATION_RECIPIENT_CATEGORIES
  .filter(({key}) => categoryKeys.includes(key))
  .map(({key, icon, text}) => ({key, icon, text})) as AppAddMembersExtraCategory[];
}

export function createChatAutomationLegacyBridge(
  tab: ChatAutomationLegacyBridgeTab
): ChatAutomationLegacyBridge {
  return {
    openRecipientsPicker(options, onSelected) {
      const selectedExtras = new Set<string>(options.selectedExtras);
      void tab.slider.createTab(AppAddMembersTab).open({
        title: options.excludeUsersOnly ? 'ChatAutomation.ExcludedChats' :
          (options.categoryKeys.includes('existingChats') ? 'ChatAutomation.ExcludeChats' : 'ChatAutomation.SelectChats'),
        placeholder: 'SearchPlaceholder',
        type: 'privacy',
        takeOut: (peerIds, extras) => onSelected(peerIds, extras),
        skippable: true,
        selectedPeerIds: options.selectedUserIds.map((userId) => userId.toPeerId(false)),
        selectedExtras,
        extraCategories: options.excludeUsersOnly ? undefined : toAppCategories(options.categoryKeys),
        extraCategoriesSectionLangKey: options.excludeUsersOnly ? undefined : 'ChatAutomation.RecipientCategories',
        peerType: ['dialogs', 'contacts'],
        exceptSelf: true,
        filterPeerTypeBy: ['isRegularUser'],
        limit: 100
      });
    },

    renderBotDialog({container, userId, onAdd}) {
      const dialogElement = appDialogsManager.addDialogNew({
        peerId: userId.toPeerId(false),
        container,
        rippleEnabled: true,
        avatarSize: 'abitbigger',
        meAsSaved: false,
        autonomous: true,
        dontSetActive: true,
        wrapOptions: {middleware: tab.middleware}
      });
      const removeDialogClickListener = attachClickEvent(dialogElement.container, () => {
        appImManager.setInnerPeer({peerId: userId.toPeerId(false)});
      });
      let active = true;
      let removeAddClickListener: (() => void) | undefined;

      if(onAdd) {
        const button = createButton('btn-primary btn-color-primary btn-control-small', {text: 'Add'});
        button.style.insetInlineEnd = '1rem';
        button.style.pointerEvents = 'all';
        button.style.position = 'absolute';
        button.style.top = '50%';
        button.style.transform = 'translateY(-50%)';
        dialogElement.container.append(button);
        const buttonTextWidth = getTextWidth(
          button.textContent,
          `${FontWeightBold} 15px ${FontFamily}`
        );
        dialogElement.container.style.paddingInlineEnd =
          `${Math.ceil(buttonTextWidth + 24 + 16 + 8)}px`;
        removeAddClickListener = attachClickEvent(button, (event) => {
          cancelEvent(event);
          onAdd();
        });
      }

      void tab.managers.appUsersManager.getUser(userId).then((user) => {
        if(!active || user?._ !== 'user') return;
        const username = user.username;
        dialogElement.dom.lastMessageSpan.replaceChildren(username ? `@${username}` : '');
      });

      return () => {
        active = false;
        removeDialogClickListener();
        removeAddClickListener?.();
        dialogElement.remove();
      };
    }
  };
}
