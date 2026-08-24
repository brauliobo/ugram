var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { AvatarNewTsx } from '@components/avatarNew';
import { ButtonMenuToggleTsx } from '@components/buttonMenuToggleTsx';
import TopbarPlate, { createTopbarPlate } from '@components/chat/topbarPlate';
import { PeerTitleTsx } from '@components/peerTitleTsx';
import isSameUserId from '@helpers/isSameUserId';
import { i18n } from '@lib/langPack';
import { createMemo, createSignal, Show } from 'solid-js';
function AutomationPlateBody(props) {
    const statusKey = createMemo(() => {
        const state = props.state();
        if (state === null || state === void 0 ? void 0 : state.paused)
            return 'ChatAutomation.BotPaused';
        if (state === null || state === void 0 ? void 0 : state.canReply)
            return 'ChatAutomation.BotManagesChat';
        return 'ChatAutomation.BotHasAccess';
    });
    const canToggle = createMemo(() => {
        const state = props.state();
        return !!((state === null || state === void 0 ? void 0 : state.paused) || (state === null || state === void 0 ? void 0 : state.canReply));
    });
    return (<TopbarPlate.Body noRipple class="person">
      <Show when={props.state()}>
        {(state) => (<>
            <AvatarNewTsx class="person-avatar" peerId={state().botId.toPeerId(false)} size={40} isDialog/>
            <div class="content">
              <div class="top">
                <div class="user-title">
                  <PeerTitleTsx peerId={state().botId.toPeerId(false)}/>
                </div>
              </div>
              <div class="bottom">
                <div class="info">{i18n(statusKey())}</div>
              </div>
            </div>
            <Show when={canToggle()}>
              <TopbarPlate.ActionButton onClick={props.onToggle}>
                {i18n(state().paused ? 'ChatAutomation.Start' : 'ChatAutomation.Stop')}
              </TopbarPlate.ActionButton>
            </Show>
            <ButtonMenuToggleTsx class="pinned-automation-menu" direction="bottom-right" buttons={[{
                    icon: 'settings',
                    text: 'ChatAutomation.ManageBot',
                    onClick: props.onManage,
                    verify: () => { var _a; return !!((_a = props.state()) === null || _a === void 0 ? void 0 : _a.manageUrl); }
                }, {
                    icon: 'delete',
                    text: 'ChatAutomation.RemoveFromChat',
                    danger: true,
                    onClick: props.onRemove,
                    verify: () => { var _a, _b; return !!(((_a = props.state()) === null || _a === void 0 ? void 0 : _a.paused) || ((_b = props.state()) === null || _b === void 0 ? void 0 : _b.canReply)); }
                }, {
                    icon: 'delete',
                    text: 'ChatAutomation.RevokeFromChat',
                    danger: true,
                    onClick: props.onRemove,
                    verify: () => { var _a, _b; return !!props.state() && !((_a = props.state()) === null || _a === void 0 ? void 0 : _a.paused) && !((_b = props.state()) === null || _b === void 0 ? void 0 : _b.canReply); }
                }]}/>
          </>)}
      </Show>
    </TopbarPlate.Body>);
}
export default function createChatAutomationPlate(topbar, chat, managers) {
    const [state, setState] = createSignal();
    const [busy, setBusy] = createSignal(false);
    let stateGeneration = 0;
    const plate = createTopbarPlate({
        modifier: 'automation',
        height: 52,
        onVisibilityChange: () => topbar.setFloating(),
        render: () => (<AutomationPlateBody state={state} onToggle={() => __awaiter(this, void 0, void 0, function* () {
                const previous = state();
                if (!previous || busy())
                    return;
                const generation = stateGeneration;
                const paused = !previous.paused;
                setBusy(true);
                setState(Object.assign(Object.assign({}, previous), { paused, canReply: !paused }));
                try {
                    yield managers.appBusinessManager.toggleConnectedBotPaused(previous.peerId, paused, previous.botId);
                }
                catch (err) {
                    if (stateGeneration === generation)
                        setState(previous);
                }
                finally {
                    if (stateGeneration === generation)
                        setBusy(false);
                }
            })} onManage={() => {
                var _a;
                const url = (_a = state()) === null || _a === void 0 ? void 0 : _a.manageUrl;
                if (url)
                    chat.appImManager.openUrl(url, true);
            }} onRemove={() => __awaiter(this, void 0, void 0, function* () {
                const previous = state();
                if (!previous || busy())
                    return;
                const generation = stateGeneration;
                setBusy(true);
                setState(undefined);
                plate.setHidden(true);
                try {
                    yield managers.appBusinessManager.disablePeerConnectedBot(previous.peerId, previous.botId);
                }
                catch (err) {
                    if (stateGeneration === generation) {
                        setState(previous);
                        plate.setHidden(false);
                    }
                }
                finally {
                    if (stateGeneration === generation)
                        setBusy(false);
                }
            })}/>)
    });
    const unset = (peerId) => {
        ++stateGeneration;
        setBusy(false);
        setState(undefined);
        plate.setHidden(true);
    };
    const set = (peerId, settings) => {
        const botId = settings === null || settings === void 0 ? void 0 : settings.business_bot_id;
        if (!peerId.isUser() || !botId) {
            return () => unset(peerId);
        }
        return () => {
            var _a, _b;
            ++stateGeneration;
            setBusy(false);
            setState({
                peerId,
                botId,
                paused: !!((_a = settings.pFlags) === null || _a === void 0 ? void 0 : _a.business_bot_paused),
                canReply: !!((_b = settings.pFlags) === null || _b === void 0 ? void 0 : _b.business_bot_can_reply),
                manageUrl: settings.business_bot_manage_url
            });
            plate.setHidden(false);
        };
    };
    const handleConnectedBotUpdate = (botId) => {
        var _a;
        const current = state();
        if (!current) {
            if (!busy() && botId && ((_a = chat.peerId) === null || _a === void 0 ? void 0 : _a.isUser())) {
                managers.appProfileManager.refreshPeerSettings(chat.peerId).catch(() => { });
            }
            return;
        }
        if (!botId || !isSameUserId(current.botId, botId)) {
            unset(current.peerId);
        }
        managers.appProfileManager.refreshPeerSettingsIfNeeded(current.peerId).catch(() => { });
    };
    return Object.assign(Object.assign({}, plate), { set, unset, handleConnectedBotUpdate });
}
