import {render} from 'solid-js/web';
import type {Component} from 'solid-js';
import {ChannelAdminLogEvent} from '@layer';
import {SliderSuperTab} from '@components/slider';
import {SuperTabProvider} from '@components/solidJsTabs/superTabProvider';
import {groupToIconMap, resolveLogEntry, type GroupType} from '@components/sidebarRight/tabs/adminRecentActions/logEntriesResolver';
import {isParticipantAdmin} from '@appManagers/utils/chats/isParticipantAdmin';
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import PeerTitle from '@components/peerTitle';
import pause from '@helpers/schedulers/pause';
import {toastNew} from '@components/toast';
import {openUserPermissionsTab} from '@components/solidJsTabs/tabs';
import SolidJSHotReloadGuardProvider from '@lib/solidjs/hotReloadGuardProvider';
import rootScope from '@lib/rootScope';
import apiManagerProxy from '@lib/apiManagerProxy';
import appImManager from '@lib/appImManager';
import {ChatType} from '@components/chat/chatType';
import {setAppSettings} from '@stores/appSettings';
import {formatDate} from '@helpers/date';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import type {AdminRecentActionsPayload} from '@components/vueTabs/adminRecentActionsModel';

export type AdminRecentActionsRenderedEntry = {
  group: GroupType,
  icon: Icon,
  renderMessage: (target: HTMLElement) => () => void,
  renderExpandableContent?: (target: HTMLElement) => () => void
};

export type AdminRecentActionsBridge = {
  isForum: (channelId: ChatId) => MaybePromise<boolean>,
  getPeerTitle: (peerId: PeerId) => MaybePromise<string>,
  formatDate: (date: Date) => HTMLElement,
  resolveEntry: (args: {
    channelId: ChatId,
    event: ChannelAdminLogEvent,
    isBroadcast: boolean,
    isForum: boolean
  }) => AdminRecentActionsRenderedEntry | null,
  renderPeerTitle: (target: HTMLElement, peerId: PeerId) => () => void,
  onParticipantClick: (channelId: ChatId, peerId: PeerId) => MaybePromise<void>,
  onViewChat: (payload: AdminRecentActionsPayload) => MaybePromise<void>
};

function renderLegacyComponent(
  target: HTMLElement,
  component: Component,
  tab: SliderSuperTab
) {
  target.replaceChildren();

  return render(() => (
    <SolidJSHotReloadGuardProvider>
      <SuperTabProvider self={tab}>
        {component({} as never)}
      </SuperTabProvider>
    </SolidJSHotReloadGuardProvider>
  ), target);
}

export function createAdminRecentActionsLegacyBridge(tab: SliderSuperTab): AdminRecentActionsBridge {
  return {
    isForum: (channelId) => apiManagerProxy.isForum(channelId.toPeerId(true)),

    getPeerTitle: (peerId) => getPeerTitle({
      peerId,
      plainText: true,
      limitSymbols: 32
    }),

    formatDate: (date) => formatDate(date, {withTime: true, shortMonth: true}),

    resolveEntry(args) {
      const resolved = resolveLogEntry(args);
      if(!resolved) return null;

      return {
        group: resolved.group,
        icon: groupToIconMap[resolved.group],
        renderMessage: (target) => renderLegacyComponent(target, resolved.Message, tab),
        renderExpandableContent: resolved.ExpandableContent ?
          (target) => renderLegacyComponent(target, resolved.ExpandableContent!, tab) :
          undefined
      };
    },

    renderPeerTitle(target, peerId) {
      const peerTitle = new PeerTitle({peerId, limitSymbols: 32});
      target.replaceChildren(peerTitle.element);
      void peerTitle.update();
      return () => {
        peerTitle.element.remove();
      };
    },

    async onParticipantClick(channelId, peerId) {
      try {
        const participant = await rootScope.managers.appProfileManager.getParticipant(channelId, peerId);
        if(!participant) throw new Error('Participant is no longer available');

        openUserPermissionsTab(
          tab.slider,
          channelId,
          participant,
          isParticipantAdmin(participant)
        );
        await pause(200);
      } catch{
        toastNew({langPackKey: 'AdminRecentActions.UserNotMemberAnymore'});
      }
    },

    onViewChat(payload) {
      setAppSettings('logsDiffView', false);
      tab.close();
      void appImManager.setInnerPeer({
        peerId: payload.channelId.toPeerId(true),
        type: ChatType.Logs
      });
    }
  };
}
