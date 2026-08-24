var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { Show, createEffect, createMemo, createResource, createSignal } from 'solid-js';
import { TopbarLive } from '@components/chat/topbarLive/topbarLive';
import { subscribeOn } from '@helpers/solid/subscribeOn';
import rootScope from '@lib/rootScope';
import { useCurrentRtmpCall } from '@components/rtmp/hooks';
import { NULL_PEER_ID } from '@appManagers/constants';
import appImManager from '@lib/appImManager';
import { useChat } from '@stores/peers';
import { useFullPeer } from '@stores/fullPeers';
import { i18n } from '@lib/langPack';
import TopbarPlate, { createTopbarPlate } from '@components/chat/topbarPlate';
/**
 * Top-level component so solid-refresh can swap it on HMR. Reads its
 * inputs (peerId signal, setHidden) through props so factory-owned state
 * — captured in `createChatLivePlate`'s closure — survives module reloads.
 */
function LivePlateBody(props) {
    const [watching, setWatching] = createSignal();
    const peerChat = useChat(() => props.peerId().toChatId());
    const [fullPeer, setFullPeer] = createSignal();
    createEffect(() => {
        const fullPeer = useFullPeer(props.peerId());
        createEffect(() => setFullPeer(fullPeer()));
    });
    const currentCall = useCurrentRtmpCall();
    const isCallActive = createMemo(() => {
        const c = peerChat();
        return !!(c &&
            c.pFlags.broadcast &&
            c.pFlags.call_active &&
            c.pFlags.call_not_empty);
    });
    const [fullCall] = createResource(fullPeer, (fullPeer) => __awaiter(this, void 0, void 0, function* () {
        const inputGroupCall = fullPeer === null || fullPeer === void 0 ? void 0 : fullPeer.call;
        if (!inputGroupCall)
            return;
        const fullCall = yield rootScope.managers.appGroupCallsManager.getGroupCallFull(inputGroupCall.id);
        return fullCall && fullCall.pFlags.rtmp_stream ?
            fullCall :
            undefined;
    }));
    const shouldShow = createMemo(() => {
        return !!(isCallActive() && currentCall.peerId() !== props.peerId() && fullCall());
    });
    subscribeOn(rootScope)('group_call_update', (call) => __awaiter(this, void 0, void 0, function* () {
        var _a;
        if (!isCallActive() || call._ !== 'groupCall')
            return;
        const fullChat = fullPeer();
        if ((fullChat === null || fullChat === void 0 ? void 0 : fullChat._) !== 'channelFull')
            return;
        if (call.id !== ((_a = fullChat.call) === null || _a === void 0 ? void 0 : _a.id))
            return;
        setWatching(call.participants_count);
    }));
    createEffect((wasPeerId) => {
        if (!peerChat() || !peerChat().pFlags.broadcast)
            return;
        if (wasPeerId !== props.peerId())
            setWatching();
        createEffect(() => {
            var _a;
            if (!isCallActive())
                setWatching();
            else
                setWatching((_a = fullCall()) === null || _a === void 0 ? void 0 : _a.participants_count);
        });
        return props.peerId();
    });
    createEffect(() => props.setHidden(!shouldShow()));
    return (<Show when={shouldShow()}>
      <TopbarLive watching={watching()} actionButton={<TopbarPlate.ActionButton onClick={() => appImManager.joinLiveStream(props.peerId())}>
            {i18n('Rtmp.Topbar.Join')}
          </TopbarPlate.ActionButton>}/>
    </Show>);
}
export default function createChatLivePlate(topbar, chat, managers) {
    const [peerId, setPeerIdSignal] = createSignal(NULL_PEER_ID);
    const plate = createTopbarPlate({
        modifier: 'live',
        height: 48,
        onVisibilityChange: () => topbar.setFloating(),
        render: ({ setHidden }) => <LivePlateBody peerId={peerId} setHidden={setHidden}/>
    });
    return Object.assign(Object.assign({}, plate), { setPeerId: (next) => setPeerIdSignal(next) });
}
