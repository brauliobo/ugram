var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import {createEffect, createMemo, createSignal, For, onCleanup, Show} from 'solid-js';
import {Portal} from 'solid-js/web';
import Button from '@components/buttonTsx';
import {CommunityPendingRequestRow} from '@components/communities/communityPendingRequest';
import showCommunityRequestError from '@components/communities/communityPendingRequestError';
import createCommunityPendingRequestActions from '@components/communities/communityPendingRequestActions';
import confirmationPopup from '@components/confirmationPopup';
import Section from '@components/section';
import {usePromiseCollector} from '@components/solidJsTabs/promiseCollector';
import {useSuperTab} from '@components/solidJsTabs/superTabProvider';
import {toastNew} from '@components/toast';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import {i18n} from '@lib/langPack';
import {useCommunity, useCommunityPeerLinkRequests} from '@stores/communities';
import {AppEditCommunityTab} from '@components/solidJsTabs/tabs';
import styles from '@components/communities/communityManagement.module.scss';
import useCommunityTabGuard from '@components/communities/useCommunityTabGuard';
export default function CommunityPendingRequests() {
    var _a, _b, _c, _d;
    const [tab] = useSuperTab();
    const promiseCollector = usePromiseCollector();
    const {communityId} = tab.payload;
    useCommunityTabGuard(tab, communityId);
    const community = useCommunity(() => communityId);
    const state = useCommunityPeerLinkRequests(() => communityId);
    const [bulkWorking, setBulkWorking] = createSignal(false);
    const [loadingMore, setLoadingMore] = createSignal(false);
    const [loadFailed, setLoadFailed] = createSignal(false);
    const [retrying, setRetrying] = createSignal(false);
    const actions = createCommunityPendingRequestActions({
        apply: (request, reject) => {
            return tab.managers.appCommunitiesManager
                .togglePeerLinkRequestApproval({
                communityId,
                peerId: getPeerId(request.peer),
                reject
            });
        },
        onError: (error, request) => {
            return showCommunityRequestError({
                error,
                managers: tab.managers,
                peerId: getPeerId(request.peer)
            });
        }
    });
    const visibleRequests = createMemo(() => {
        var _a;
        const staged = actions.stagedPeerIds();
        return (((_a = state()) === null || _a === void 0 ? void 0 : _a.requests) || []).filter((request) => {
            return !staged.has(getPeerId(request.peer));
        });
    });
    const totalCount = () => { var _a; return ((_a = state()) === null || _a === void 0 ? void 0 : _a.totalCount) || visibleRequests().length; };
    const onlyAdminsCanAdd = () => {
        var _a;
        const value = community();
        return (value === null || value === void 0 ? void 0 : value._) === 'community' &&
            !!((_a = value.default_banned_rights) === null || _a === void 0 ? void 0 : _a.pFlags.manage_linked_peers);
    };
    let loadMoreSentinel;
    const loadInitial = () => __awaiter(this, void 0, void 0, function* () {
        setRetrying(true);
        try {
            yield tab.managers.appCommunitiesManager
                .getPeerLinkRequests({communityId});
            setLoadFailed(false);
        }
        catch(error) {
            console.error('load community requests error', error);
            setLoadFailed(true);
            toastNew({langPackKey: 'Community.RequestsLoadFailed'});
        }
        finally {
            setRetrying(false);
        }
    });
    const initialLoad = loadInitial();
    promiseCollector.collect(initialLoad);
    let hadLoadedState = !!((_a = state()) === null || _a === void 0 ? void 0 : _a.loaded);
    createEffect(() => {
        var _a;
        const loaded = !!((_a = state()) === null || _a === void 0 ? void 0 : _a.loaded);
        if(hadLoadedState && !loaded && !retrying()) {
            void loadInitial();
        }
        hadLoadedState = loaded;
    });
    const applyAll = (reject) => __awaiter(this, void 0, void 0, function* () {
        if(bulkWorking()) {
            return;
        }
        const count = totalCount();
        try {
            yield confirmationPopup({
                titleLangKey: reject ?
                    'Community.DeclineAllRequests' :
                    'Community.AddAllRequests',
                descriptionLangKey: reject ?
                    'Community.DeclineAllRequestsConfirm' :
                    'Community.AddAllRequestsConfirm',
                descriptionLangArgs: [count],
                button: {
                    langKey: reject ? 'Decline' : 'Add',
                    isDanger: reject
                }
            });
        }
        catch(_a) {
            return;
        }
        setBulkWorking(true);
        try {
            yield actions.flush();
            yield tab.managers.appCommunitiesManager
                .toggleAllPeerLinkRequestApproval(communityId, reject);
            tab.close();
            toastNew({
                langPackKey: reject ?
                    'Community.RequestsDeclined' :
                    'Community.RequestsAdded',
                langPackArguments: [count]
            });
        }
        catch(error) {
            yield showCommunityRequestError({
                error: error,
                managers: tab.managers
            });
        }
        finally {
            setBulkWorking(false);
        }
    });
    const loadMore = () => __awaiter(this, void 0, void 0, function* () {
        var _a;
        const nextOffset = (_a = state()) === null || _a === void 0 ? void 0 : _a.nextOffset;
        if(!nextOffset || loadingMore()) {
            return;
        }
        setLoadingMore(true);
        try {
            yield tab.managers.appCommunitiesManager.getPeerLinkRequests({
                communityId,
                offset: nextOffset
            });
        }
        catch(error) {
            console.error('load more community requests error', error);
            toastNew({langPackKey: 'Community.RequestsLoadFailed'});
        }
        finally {
            setLoadingMore(false);
        }
    });
    createEffect(() => {
        var _a;
        const nextOffset = (_a = state()) === null || _a === void 0 ? void 0 : _a.nextOffset;
        if(!nextOffset || !loadMoreSentinel || !window.IntersectionObserver) {
            return;
        }
        const observer = new IntersectionObserver((entries) => {
            if(entries.some((entry) => entry.isIntersecting)) {
                void loadMore();
            }
        }, {
            root: tab.scrollable.container,
            rootMargin: '200px 0px'
        });
        observer.observe(loadMoreSentinel);
        onCleanup(() => observer.disconnect());
    });
    const openSettings = () => {
        const existingTab = tab.slider.getTab(AppEditCommunityTab);
        if((existingTab === null || existingTab === void 0 ? void 0 : existingTab.payload.communityId) === communityId) {
            void tab.slider.closeTabsUntilTab(existingTab);
            return;
        }
        void tab.slider.createTab(AppEditCommunityTab).open({communityId});
    };
    const caption = () => {
        if(!onlyAdminsCanAdd()) {
            return;
        }
        return (<span>
        {i18n('Community.PendingRequestsInfo')}
        {' '}
        <button type="button" class={styles.captionAction} onClick={openSettings}>
          {i18n('Community.ChangeSettings')}
        </button>
      </span>);
    };
    createEffect(() => {
        var _a;
        tab.scrollable.container.classList.toggle(styles.bulkActionsScrollable, !!((_a = state()) === null || _a === void 0 ? void 0 : _a.loaded) && totalCount() > 0);
    });
    onCleanup(() => {
        tab.scrollable.container.classList.remove(styles.bulkActionsScrollable);
    });
    return (<>
      <div class={styles.root}>
        <Show when={loadFailed() && !((_b = state()) === null || _b === void 0 ? void 0 : _b.loaded)}>
          <Section>
            <div class={styles.empty}>
              {i18n('Community.RequestsLoadFailed')}
              <div class={styles.retryAction}>
                <Button primaryTransparent disabled={retrying()} text="Community.Retry" onClick={loadInitial}/>
              </div>
            </div>
          </Section>
        </Show>

        <Show when={(_c = state()) === null || _c === void 0 ? void 0 : _c.loaded}>
          <Section name={visibleRequests().length ?
            'Community.PendingRequestsCount' :
            undefined} nameArgs={[totalCount()]} caption={caption()} captionTop>
            <For each={visibleRequests()}>
              {(request) => (<CommunityPendingRequestRow request={request} disabled={bulkWorking()} onApply={actions.stage}/>)}
            </For>

            <Show when={!visibleRequests().length}>
              <div class={styles.empty}>
                {i18n('Community.NoPendingRequests')}
              </div>
            </Show>

            <div ref={loadMoreSentinel} class={styles.loadMoreSentinel} aria-hidden="true"/>
          </Section>
        </Show>
      </div>

      <Show when={((_d = state()) === null || _d === void 0 ? void 0 : _d.loaded) && totalCount() > 0}>
        <Portal mount={tab.content}>
          <div class={styles.stickyBulkActions}>
            <Button class={`${styles.bulkAction} ${styles.bulkActionUppercase} ${styles.danger} text-bold`} primaryTransparent disabled={bulkWorking()} text="Community.DeclineAll" onClick={() => applyAll(true)}/>
            <Button class={styles.bulkAction} primaryFilled disabled={bulkWorking()} text="Community.AddAll" onClick={() => applyAll(false)}/>
          </div>
        </Portal>
      </Show>
    </>);
}
