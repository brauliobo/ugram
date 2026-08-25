var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import {render} from 'solid-js/web';
import {SuperTabProvider} from '@components/solidJsTabs/superTabProvider';
import {groupToIconMap, resolveLogEntry} from '@components/sidebarRight/tabs/adminRecentActions/logEntriesResolver';
import {isParticipantAdmin} from '@appManagers/utils/chats/isParticipantAdmin';
import PeerTitle from '@components/peerTitle';
import pause from '@helpers/schedulers/pause';
import {toastNew} from '@components/toast';
import {openUserPermissionsTab} from '@components/solidJsTabs/tabs';
import SolidJSHotReloadGuardProvider from '@lib/solidjs/hotReloadGuardProvider';
import rootScope from '@lib/rootScope';
import apiManagerProxy from '@lib/apiManagerProxy';
import appImManager from '@lib/appImManager';
import {ChatType} from '@components/chat/chatType';
import {setAppSettings} from '@helpers/solid/appSettings';
import {formatDate} from '@helpers/date';
import getPeerTitle from '@components/wrappers/getPeerTitle';
function renderLegacyComponent(target, component, tab) {
    target.replaceChildren();
    return render(() => (<SolidJSHotReloadGuardProvider>
      <SuperTabProvider self={tab}>
        {component({})}
      </SuperTabProvider>
    </SolidJSHotReloadGuardProvider>), target);
}
export function createAdminRecentActionsLegacyBridge(tab) {
    return {
        isForum: (channelId) => apiManagerProxy.isForum(channelId.toPeerId(true)),
        getPeerTitle: (peerId) => getPeerTitle({
            peerId,
            plainText: true,
            limitSymbols: 32
        }),
        formatDate: (date) => formatDate(date, {withTime: true, shortMonth: true}),
        resolveEntry(args) {
            const resolved = resolveLogEntry({
                ...args,
                channel: apiManagerProxy.getChat(args.channelId)
            });
            if(!resolved)
                return null;
            return {
                group: resolved.group,
                icon: groupToIconMap[resolved.group],
                renderMessage: (target) => renderLegacyComponent(target, resolved.Message, tab),
                renderExpandableContent: resolved.ExpandableContent ?
                    (target) => renderLegacyComponent(target, resolved.ExpandableContent, tab) :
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
        onParticipantClick(channelId, peerId) {
            return __awaiter(this, void 0, void 0, function* () {
                try {
                    const participant = yield rootScope.managers.appProfileManager.getParticipant(channelId, peerId);
                    if(!participant)
                        throw new Error('Participant is no longer available');
                    openUserPermissionsTab(tab.slider, channelId, participant, isParticipantAdmin(participant));
                    yield pause(200);
                }
                catch(_a) {
                    toastNew({langPackKey: 'AdminRecentActions.UserNotMemberAnymore'});
                }
            });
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
