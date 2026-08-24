var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { i18n } from '@lib/langPack';
import callbackify from '@helpers/callbackify';
import ripple from '@components/ripple';
import confirmationPopup from '@components/confirmationPopup';
import classNames from '@helpers/string/classNames';
import { createSignal, For, Show } from 'solid-js';
import TopbarPlate, { createTopbarPlate } from '@components/chat/topbarPlate';
const LANG_KEY_MAP = {
    add_contact: 'AddContact',
    autoarchived: 'Unarchive',
    block_contact: 'BlockUser',
    report_spam: 'DeleteReportSpam'
};
function ActionsPlateBody(props) {
    return (<TopbarPlate.Body class={classNames(props.disabled() && 'is-disabled')}>
      <Show when={props.buttons()}>
        {(btns) => (<For each={btns()}>
            {(action, i) => {
                const total = btns().length;
                const button = (<div class={classNames('pinned-actions-button', action.danger ? 'danger' : 'primary', total > 1 && 'half', total > 1 && (i() === 0 ? 'is-first' : 'is-last'))} onClick={() => action.onClick()}>
                  {(() => {
                        const text = i18n(LANG_KEY_MAP[action.key]);
                        text.classList.add('pinned-actions-button-text');
                        return text;
                    })()}
                </div>);
                ripple(button);
                return button;
            }}
          </For>)}
      </Show>
      <div class="pinned-container-wrapper-utils pinned-actions-wrapper-utils">
        <TopbarPlate.CloseButton onClick={props.onClose}/>
      </div>
    </TopbarPlate.Body>);
}
export default function createChatActionsPlate(topbar, chat, managers, peerSettingsConsumer) {
    const [buttons, setButtons] = createSignal();
    const [disabled, setDisabled] = createSignal(false);
    let currentPeerId;
    let activeActions = [];
    const freeze = (promise) => __awaiter(this, void 0, void 0, function* () {
        setDisabled(true);
        try {
            yield promise;
        }
        catch (err) {
        }
        setDisabled(false);
    });
    const actions = [{
            key: 'autoarchived',
            onClick: () => __awaiter(this, void 0, void 0, function* () {
                const promise = managers.appMessagesManager.editPeerFolders([currentPeerId], 0);
                freeze(promise);
            })
        }, {
            key: 'block_contact',
            onClick: () => {
                topbar.blockUser(activeActions.some((action) => action.key === 'report_spam'), true, (promise) => freeze(promise));
            },
            danger: true
        }, {
            key: 'add_contact',
            onClick: () => topbar.addContact()
        }, {
            key: 'report_spam',
            onClick: () => __awaiter(this, void 0, void 0, function* () {
                const peerId = currentPeerId;
                if (peerId.isUser()) {
                    actions.find((action) => action.key === 'block_contact').onClick();
                }
                else {
                    yield confirmationPopup({
                        titleLangKey: 'Chat.Confirm.ReportSpam.Header',
                        descriptionLangKey: (yield managers.appPeersManager.isBroadcast(peerId)) ?
                            'Chat.Confirm.ReportSpam.Channel' :
                            'Chat.Confirm.ReportSpam.Group',
                        button: { langKey: 'ReportChat' }
                    });
                    const promise = Promise.all([
                        managers.appMessagesManager.reportSpam(peerId),
                        managers.appChatsManager.leave(peerId.toChatId())
                    ]);
                    freeze(promise);
                }
            }),
            danger: true
        }];
    const onClose = () => {
        if (currentPeerId !== undefined) {
            managers.appProfileManager.hidePeerSettingsBar(currentPeerId);
        }
        unsetOwn(currentPeerId);
    };
    const plate = createTopbarPlate({
        modifier: 'actions',
        height: 52,
        onVisibilityChange: () => topbar.setFloating(),
        render: () => <ActionsPlateBody buttons={buttons} disabled={disabled} onClose={onClose}/>
    });
    const unsetOwn = (peerId) => {
        currentPeerId = peerId;
        activeActions = [];
        setButtons(undefined);
        plate.setHidden(true);
    };
    const unset = (peerId) => {
        unsetOwn(peerId);
        peerSettingsConsumer === null || peerSettingsConsumer === void 0 ? void 0 : peerSettingsConsumer.unset(peerId);
    };
    const set = (peerId, settings) => {
        const peerSettingsCallback = peerSettingsConsumer === null || peerSettingsConsumer === void 0 ? void 0 : peerSettingsConsumer.set(peerId, settings);
        const supportedActions = (settings === null || settings === void 0 ? void 0 : settings.pFlags) ?
            actions.filter((action) => settings.pFlags[action.key]) :
            [];
        if (!supportedActions.length)
            return () => {
                unsetOwn(peerId);
                peerSettingsCallback === null || peerSettingsCallback === void 0 ? void 0 : peerSettingsCallback();
            };
        return () => {
            currentPeerId = peerId;
            activeActions = supportedActions;
            const filtered = supportedActions.slice(0, 2);
            setButtons(filtered);
            plate.setHidden(false);
            chat.bubbles.setPeerSettings(peerId, settings);
            peerSettingsCallback === null || peerSettingsCallback === void 0 ? void 0 : peerSettingsCallback();
        };
    };
    const setPeerId = (peerId) => {
        return Promise.all([
            managers.acknowledged.appProfileManager.getPeerSettings(peerId)
        ]).then(([peerSettingsAcked]) => {
            return {
                cached: peerSettingsAcked.cached,
                result: callbackify(peerSettingsAcked.result, (peerSettings) => set(peerId, peerSettings))
            };
        });
    };
    return Object.assign(Object.assign({}, plate), { set,
        unset,
        setPeerId });
}
