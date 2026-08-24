import type {ChannelParticipant, Chat, ChatBannedRights} from '@layer';
import type {AppManagers} from '@lib/managers';
import ListenerSetter from '@helpers/listenerSetter';
import ScrollableLoader from '@helpers/scrollableLoader';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import findUpTag from '@helpers/dom/findUpTag';
import replaceContent from '@helpers/dom/replaceContent';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import {ChatPermissions} from '@components/sidebarRight/tabs/groupPermissions/sharedPermissions';
import RangeStepsSelector from '@components/rangeStepsSelector';
import appDialogsManager, {DIALOG_LIST_ELEMENT_TAG, type DialogDom} from '@lib/appDialogsManager';
import Row from '@components/row';
import showPickUserPopup from '@components/popups/pickUser';
import rootScope from '@lib/rootScope';
import {i18n, join} from '@lib/langPack';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import Icon from '@components/icon';
import showConvertToGigagroupPopup from '@components/popups/convertToGigagroup';
import type {
  GroupPermissionsBridges,
  GroupPermissionsExceptionsBridge,
  GroupPermissionsField,
  GroupPermissionsManagers,
  GroupPermissionsPermissionsBridge,
  GroupPermissionsRangeBridge,
  GroupPermissionsTabBridge
} from '@components/vueTabs/groupPermissionsModel';

function createPermissionsBridge(
  tab: GroupPermissionsTabBridge,
  managers: AppManagers,
  options: Parameters<GroupPermissionsBridges['createPermissions']>[0]
): GroupPermissionsPermissionsBridge {
  const permissions = new ChatPermissions({
    chatId: options.chatId,
    listenerSetter: tab.listenerSetter,
    appendTo: options.appendTo,
    forChat: true,
    onSomethingChanged: options.onChange
  }, managers);

  return {
    fields: permissions.fields.map((field) => ({
      flags: field.flags,
      exceptionText: field.exceptionText
    })),
    takeOut: () => permissions.takeOut(),
    dispose: () => undefined
  };
}

function createRangeBridge(
  tab: GroupPermissionsTabBridge,
  options: Parameters<GroupPermissionsBridges['createRange']>[0]
): GroupPermissionsRangeBridge {
  let enabled = options.initialValue !== undefined || !options.allowDisable;
  let currentValue = options.initialValue ?? options.values[0];
  const selector = new RangeStepsSelector<number>({
    middleware: tab.middleware,
    generateStep: (value) => [value.toString(), value],
    onValue: (value) => {
      currentValue = value;
      options.onValue(enabled ? value : undefined);
    }
  });
  selector.setSteps(selector.generateSteps(options.values), Math.max(0, options.values.indexOf(currentValue)));
  options.appendTo.append(selector.container);

  return {
    getValue: () => enabled ? currentValue : undefined,
    setEnabled(nextEnabled) {
      enabled = nextEnabled;
      options.onValue(enabled ? currentValue : undefined);
    },
    dispose: () => selector.removeListeners()
  };
}

function createExceptionsBridge(
  tab: GroupPermissionsTabBridge,
  managers: GroupPermissionsManagers,
  options: Parameters<GroupPermissionsBridges['createExceptions']>[0]
): GroupPermissionsExceptionsBridge {
  let chatId = options.chatId;
  const list = appDialogsManager.createChatList({new: true});
  let exceptionsCount = 0;
  let loader: ScrollableLoader | undefined;
  const participants = new Map<PeerId, ChannelParticipant.channelParticipantBanned>();

  const setLength = () => {
    replaceContent(
      addRow.subtitle,
      i18n(exceptionsCount ? 'Permissions.ExceptionsCount' : 'Permissions.NoExceptions', [exceptionsCount])
    );
  };

  const setSubtitle = async(dom: DialogDom, participant: ChannelParticipant.channelParticipantBanned) => {
    const defaultChat = await managers.appChatsManager.getChat(chatId) as Chat.channel;
    const cantWhat = options.fields().flatMap((field) => {
      const flag = field.flags[0] as keyof ChatBannedRights['pFlags'];
      return participant.banned_rights.pFlags[flag] && !defaultChat.default_banned_rights.pFlags[flag] ?
        [field.exceptionText] : [];
    });
    if(cantWhat.length) {
      dom.lastMessageSpan.replaceChildren(...join(cantWhat.map((key) => i18n(key)), false));
      dom.lastMessageSpan.classList.remove('hide');
    } else {
      dom.lastMessageSpan.replaceChildren(i18n('UserRestrictionsBy', [
        await wrapPeerTitle({peerId: participant.kicked_by.toPeerId(false)})
      ]));
      dom.lastMessageSpan.classList.remove('hide');
    }
  };

  const add = (participant: ChannelParticipant.channelParticipantBanned, append: boolean) => {
    const peerId = getPeerId(participant.peer);
    const dialogElement = appDialogsManager.addDialogNew({
      peerId,
      container: list,
      rippleEnabled: true,
      avatarSize: 'abitbigger',
      append,
      wrapOptions: {middleware: tab.middleware}
    });
    participants.set(peerId, participant);
    (dialogElement.dom.listEl as any).dialogElement = dialogElement;
    void setSubtitle(dialogElement.dom, participant);
  };

  const load = () => {
    loader = new ScrollableLoader({
      scrollable: tab.scrollable,
      getPromise: () => managers.appProfileManager.getChannelParticipants({
        id: chatId,
        filter: {_: 'channelParticipantsBanned', q: ''},
        limit: 50,
        offset: list.childElementCount
      }).then((result) => {
        result.participants.forEach((participant) => add(participant as ChannelParticipant.channelParticipantBanned, true));
        exceptionsCount = result.count;
        setLength();
        return result.participants.length < 50 || result.count === list.childElementCount;
      })
    });
    return loader.load();
  };

  const addRow = new Row({
    titleLangKey: 'ChannelAddException',
    subtitleLangKey: 'Loading',
    icon: 'adduser',
    clickable: () => showPickUserPopup({
      titleLangKey: 'Exceptions',
      peerType: ['channelParticipants'],
      placeholder: 'ExceptionModal.Search.Placeholder',
      peerId: -chatId,
      exceptSelf: true,
      onSelect: (chosen) => {
        setTimeout(() => options.onOpen(chosen[0].peerId), 0);
      }
    }),
    listenerSetter: tab.listenerSetter
  });
  options.addTo.append(addRow.container);
  options.listTo.append(list);
  setLength();

  attachClickEvent(list, (event) => {
    const target = findUpTag(event.target, DIALOG_LIST_ELEMENT_TAG);
    if(!target) return;
    options.onOpen(target.dataset.peerId.toPeerId());
  }, {listenerSetter: tab.listenerSetter});

  tab.listenerSetter.add(rootScope)('chat_participant', (update) => {
    const newParticipant = update.new_participant as ChannelParticipant.channelParticipantBanned;
    const previousParticipant = update.prev_participant;
    const peerId = update.user_id.toPeerId(false);
    const needAdd = newParticipant?._ === 'channelParticipantBanned' &&
      !newParticipant.banned_rights.pFlags.view_messages;
    if(newParticipant) participants.set(peerId, newParticipant);
    else participants.delete(peerId);

    const listItem = list.querySelector(`[data-peer-id="${peerId}"]`) as HTMLElement & {dialogElement?: any};
    if(needAdd) {
      if(!listItem) add(newParticipant, false);
      else void setSubtitle(listItem.dialogElement.dom, newParticipant);
      if(previousParticipant?._ !== 'channelParticipantBanned') exceptionsCount++;
    } else {
      listItem?.dialogElement?.remove();
      if(previousParticipant?._ === 'channelParticipantBanned') exceptionsCount--;
    }
    setLength();
  });

  void Promise.resolve(tab.managers.appChatsManager.isChannel(chatId)).then((isChannel) => {
    if(isChannel) void load();
  });

  return {
    setChatId(nextChatId) {
      chatId = nextChatId;
      void Promise.resolve(tab.managers.appChatsManager.isChannel(chatId)).then((isChannel) => {
        if(isChannel) void load();
      });
    },
    dispose: () => {
      loader = undefined;
      list.remove();
      addRow.container.remove();
    }
  };
}

export function createGroupPermissionsBridges(
  tab: GroupPermissionsTabBridge,
  managers: GroupPermissionsManagers
): GroupPermissionsBridges {
  return {
    createPermissions: (options) => createPermissionsBridge(tab, tab.managers, options),
    createRange: (options) => createRangeBridge(tab, options),
    createExceptions: (options) => createExceptionsBridge(tab, managers, options),
    subscribeToMigration: (listener) => {
      tab.listenerSetter.add(rootScope)('dialog_migrate', ({migrateFrom, migrateTo}) => {
        listener(migrateFrom, migrateTo);
      });
      return () => undefined;
    },
    handleChannelsTooMuch: (callback) => import('@components/popups/channelsTooMuch')
      .then(({handleChannelsTooMuch}) => handleChannelsTooMuch(callback)),
    convertToGigagroup: (chatId) => showConvertToGigagroupPopup(chatId)
  };
}
