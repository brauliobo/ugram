var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createEffect, createSignal, onCleanup, Show } from 'solid-js';
import { Portal } from 'solid-js/web';
import Button from '@components/buttonTsx';
import useCommunityTabGuard from '@components/communities/useCommunityTabGuard';
import Section from '@components/section';
import createMiddleware from '@helpers/solid/createMiddleware';
import { i18n } from '@lib/langPack';
import { usePromiseCollector } from '@components/solidJsTabs/promiseCollector';
import { useSuperTab } from '@components/solidJsTabs/superTabProvider';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import createChatRemovedUsersSource from './chatRemovedUsersSource';
import createCommunityRemovedUsersSource from './communityRemovedUsersSource';
import { isRemovedParticipant } from './removedUsersSource';
const RemovedUsers = () => {
    var _a;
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
    const [source, setSource] = createSignal();
    const [selector, setSelector] = createSignal();
    const [captionElement, setCaptionElement] = createSignal();
    onCleanup(() => {
        var _a, _b;
        tab.container.classList.remove('edit-peer-container', 'removed-users-container');
        (_b = (_a = selector()) === null || _a === void 0 ? void 0 : _a.container) === null || _b === void 0 ? void 0 : _b.remove();
    });
    createEffect(() => {
        const currentSelector = selector();
        const element = captionElement();
        if (currentSelector && element) {
            currentSelector.scrollable.container.insertBefore(element, currentSelector.heightContainer);
        }
    });
    promiseCollector.collect((() => __awaiter(void 0, void 0, void 0, function* () {
        var _a;
        const removedUsersSource = communityId === undefined ?
            yield createChatRemovedUsersSource({ tab, chatId, middleware }) :
            yield createCommunityRemovedUsersSource({
                tab,
                communityId,
                middleware
            });
        if (!middleware()) {
            return;
        }
        tab.container.classList.add('edit-peer-container', 'removed-users-container');
        const selectorResult = removedUsersSource.createSelector({
            appendTo: tab.content,
            managers: tab.managers,
            middleware,
            getSubtitleForElement: (participantId) => __awaiter(void 0, void 0, void 0, function* () {
                var _a;
                const participant = (_a = selector()) === null || _a === void 0 ? void 0 : _a.participants.get(participantId);
                if (!isRemovedParticipant(participant)) {
                    return;
                }
                return i18n('UserRemovedBy', [
                    yield wrapPeerTitle({
                        peerId: participant.kicked_by.toPeerId(false)
                    })
                ]);
            })
        });
        setSelector(selectorResult.selector);
        (_a = selectorResult.selector.scrollable.container.querySelector('.gradient-delimiter')) === null || _a === void 0 ? void 0 : _a.remove();
        removedUsersSource.attachSelectorBehavior(selectorResult.selector);
        setSource(removedUsersSource);
        yield selectorResult.loadPromise;
    }))());
    return (<>
      <Portal mount={tab.content}>
        <Show when={(_a = source()) === null || _a === void 0 ? void 0 : _a.canChangePermissions}>
          <Button.Corner class="is-visible" icon="addmember_filled" aria-label={i18n('RemovedUsers').textContent} tabIndex={0} onClick={() => { var _a; return (_a = source()) === null || _a === void 0 ? void 0 : _a.openAddParticipant(); }}/>
        </Show>
      </Portal>

      <Show when={source()}>
        {(source) => (<Show when={selector()}>
            {(selector) => (<Portal mount={selector().scrollable.container}>
                <Section ref={setCaptionElement} noContent caption={source().caption}/>
              </Portal>)}
          </Show>)}
      </Show>
    </>);
};
export default RemovedUsers;
