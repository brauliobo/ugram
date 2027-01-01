import {CHAT_AUTOMATION_RECIPIENT_CATEGORIES} from '@components/vueTabs/chatAutomationModel';
import {PEER_SOURCE} from '@components/vueTabs/peerSelectorController';

export function createChatAutomationRecipientsPayload(options, onSelected) {
  const extraCategories = options.excludeUsersOnly ? undefined : CHAT_AUTOMATION_RECIPIENT_CATEGORIES
    .filter(({key}) => options.categoryKeys.includes(key))
    .map(({key, icon, text}) => ({key, icon, text}));

  return {
    title: options.excludeUsersOnly ? 'ChatAutomation.ExcludedChats' :
      (options.categoryKeys.includes('existingChats') ? 'ChatAutomation.ExcludeChats' : 'ChatAutomation.SelectChats'),
    placeholder: 'SearchPlaceholder',
    type: 'privacy',
    takeOut: (peerIds, extras) => onSelected(peerIds, extras),
    skippable: true,
    selectedPeerIds: options.selectedUserIds.map((userId) => userId.toPeerId(false)),
    selectedExtras: new Set(options.selectedExtras),
    extraCategories,
    extraCategoriesSectionLangKey: options.excludeUsersOnly ? undefined : 'ChatAutomation.RecipientCategories',
    peerType: [PEER_SOURCE.DIALOGS, PEER_SOURCE.CONTACTS],
    exceptSelf: true,
    filterPeerTypeBy: ['isRegularUser'],
    limit: 100
  };
}
