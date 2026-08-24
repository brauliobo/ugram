var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createSignal, onCleanup, Show } from 'solid-js';
import { Portal } from 'solid-js/web';
import Button from '@components/buttonTsx';
import CheckboxFieldTsx from '@components/checkboxFieldTsx';
import useCommunityTabGuard from '@components/communities/useCommunityTabGuard';
import Row from '@components/rowTsx';
import Section from '@components/section';
import createMiddleware from '@helpers/solid/createMiddleware';
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import { isParticipantAdmin } from '@lib/appManagers/utils/chats/isParticipantAdmin';
import { i18n } from '@lib/langPack';
import { usePromiseCollector } from '@components/solidJsTabs/promiseCollector';
import { useSuperTab } from '@components/solidJsTabs/superTabProvider';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import createChatAdministratorsSource from './chatAdministratorsSource';
import createCommunityAdministratorsSource from './communityAdministratorsSource';
const ChatAdministrators = () => {
    var _a, _b;
    const [tab] = useSuperTab();
    const promiseCollector = usePromiseCollector();
    const communityId = 'communityId' in tab.payload ?
        tab.payload.communityId :
        undefined;
    const chatId = 'chatId' in tab.payload ? tab.payload.chatId : undefined;
    if (communityId !== undefined) {
        useCommunityTabGuard(tab, communityId);
    }
    const middlewareHelper = createMiddleware();
    const middleware = middlewareHelper.get(tab.middlewareHelper.get());
    const [administratorSource, setAdministratorSource] = createSignal();
    const [selector, setSelector] = createSignal();
    const [antiSpamChecked, setAntiSpamChecked] = createSignal(false);
    let openPermissions;
    onCleanup(() => {
        var _a, _b;
        tab.container.classList.remove('edit-peer-container', 'chat-administrators-container');
        (_b = (_a = selector()) === null || _a === void 0 ? void 0 : _a.container) === null || _b === void 0 ? void 0 : _b.remove();
    });
    promiseCollector.collect((() => __awaiter(void 0, void 0, void 0, function* () {
        var _a, _b;
        const source = communityId === undefined ?
            yield createChatAdministratorsSource({
                tab,
                chatId,
                middleware
            }) :
            yield createCommunityAdministratorsSource({ tab, communityId });
        if (!middleware()) {
            return;
        }
        tab.container.classList.add('edit-peer-container', 'chat-administrators-container');
        const syncParticipant = (participantId, updatedParticipant) => __awaiter(void 0, void 0, void 0, function* () {
            if (!middleware()) {
                return;
            }
            const currentSelector = selector();
            if (!currentSelector) {
                return;
            }
            if (!updatedParticipant || !isParticipantAdmin(updatedParticipant)) {
                currentSelector.participants.delete(participantId);
                currentSelector.deletePeerId(participantId);
                return;
            }
            const updatedParticipantId = getParticipantPeerId(updatedParticipant);
            currentSelector.participants.set(updatedParticipantId, updatedParticipant);
            if (!currentSelector.getElementByKey(updatedParticipantId)) {
                yield currentSelector.renderResultsFunc([updatedParticipantId], false);
            }
        });
        openPermissions = (participantOrPeerId) => {
            const currentSelector = selector();
            const participant = typeof (participantOrPeerId) === 'object' ?
                participantOrPeerId :
                currentSelector === null || currentSelector === void 0 ? void 0 : currentSelector.participants.get(participantOrPeerId);
            const participantId = participant ?
                getParticipantPeerId(participant) :
                participantOrPeerId;
            source.openPermissions({
                participantId,
                participant,
                onUpdated: (updatedParticipant) => {
                    return syncParticipant(participantId, updatedParticipant);
                }
            });
        };
        const selectorResult = source.createSelector({
            appendTo: tab.content,
            managers: tab.managers,
            middleware,
            getSubtitleForElement: (peerId) => __awaiter(void 0, void 0, void 0, function* () {
                var _a;
                const participant = (_a = selector()) === null || _a === void 0 ? void 0 : _a.participants.get(peerId);
                if (!participant) {
                    return;
                }
                if (participant._ === 'channelParticipantCreator' ||
                    participant._ === 'chatParticipantCreator') {
                    return i18n('ChannelCreator');
                }
                let promotedBy;
                if (participant._ === 'channelParticipantAdmin') {
                    promotedBy = participant.promoted_by;
                }
                else if (participant._ === 'chatParticipantAdmin') {
                    promotedBy = participant.inviter_id;
                }
                else {
                    return;
                }
                return i18n('EditAdminPromotedBy', [
                    yield wrapPeerTitle({ peerId: promotedBy.toPeerId(false) })
                ]);
            }),
            onSelect: (participantId) => {
                var _a;
                openPermissions(((_a = selector()) === null || _a === void 0 ? void 0 : _a.participants.get(participantId)) || participantId);
            }
        });
        setSelector(selectorResult.selector);
        (_a = source.attachSelectorBehavior) === null || _a === void 0 ? void 0 : _a.call(source, selectorResult.selector);
        setAntiSpamChecked(!!((_b = source.antiSpam) === null || _b === void 0 ? void 0 : _b.checked));
        setAdministratorSource(source);
        yield selectorResult.loadPromise;
    }))());
    const toggleAntiSpam = (checked) => __awaiter(void 0, void 0, void 0, function* () {
        var _a;
        const antiSpam = (_a = administratorSource()) === null || _a === void 0 ? void 0 : _a.antiSpam;
        if (!antiSpam || checked === antiSpamChecked()) {
            return;
        }
        const previousChecked = antiSpamChecked();
        setAntiSpamChecked(checked);
        try {
            yield antiSpam.toggle(checked);
        }
        catch (error) {
            console.error('toggleAntiSpam error', error);
            setAntiSpamChecked(previousChecked);
        }
    });
    return (<>
      <Portal mount={tab.content}>
        <Show when={(_a = administratorSource()) === null || _a === void 0 ? void 0 : _a.canAddAdmins}>
          <Button.Corner class="is-visible" icon="addmember_filled" aria-label={i18n('EditAdminAddAdmins').textContent} tabIndex={0} onClick={() => {
            var _a;
            (_a = administratorSource()) === null || _a === void 0 ? void 0 : _a.openAddAdmin(openPermissions);
        }}/>
        </Show>
      </Portal>

      <Show when={(_b = administratorSource()) === null || _b === void 0 ? void 0 : _b.antiSpam}>
        {(antiSpam) => (<Show when={selector()}>
            {(selector) => (<Portal mount={selector().scrollable.container}>
                <Section noDelimiter caption="ChannelAntiSpamInfo">
                  <Row>
                    <Row.CheckboxFieldToggle>
                      <CheckboxFieldTsx toggle checked={antiSpamChecked()} disabled={antiSpam().disabled} onChange={(checked) => void toggleAntiSpam(checked)}/>
                    </Row.CheckboxFieldToggle>
                    <Row.Title>{i18n('ChannelAntiSpam')}</Row.Title>
                  </Row>
                </Section>
              </Portal>)}
          </Show>)}
      </Show>
    </>);
};
export default ChatAdministrators;
