var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { ButtonIconTsx } from '@components/buttonIconTsx';
import { useCreatePollLimits } from '@components/popups/createPoll/useCreatePollLimits';
import { RemainingTime } from '@components/remainingTime';
import ripple from '@components/ripple';
import Space from '@components/space';
import { toastNew } from '@components/toast';
import PhotoTsx from '@components/wrappers/photoTsx';
import VideoTsx from '@components/wrappers/videoTsx';
import { setCaretAtEnd } from '@helpers/dom/setCaretAt';
import { keepMe } from '@helpers/keepMe';
import mediaSizes from '@helpers/mediaSizes';
import { attachHotClassName } from '@helpers/solid/classname';
import createMiddleware from '@helpers/solid/createMiddleware';
import { I18nTsx } from '@helpers/solid/i18n';
import { subscribeOn } from '@helpers/solid/subscribeOn';
import { wrapAsyncClickHandler } from '@helpers/wrapAsyncClickHandler';
import { getActivePollVoteRestriction, getPollVotePrecheckRestriction, getPollVoteRestrictionPeerId, isExpiringPollVoteRestriction, isPollVoteRestrictionActive, isRegularPollMessage, POLL_VOTE_RESTRICTION_EXPIRY } from '@appManagers/utils/polls/pollVoteRestriction';
import { sliceTextWithEntities } from '@lib/richTextProcessor/sliceTextWithEntities';
import wrapDraftText from '@lib/richTextProcessor/wrapDraftText';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import { useAppConfig } from '@stores/appState';
import { usePeer } from '@stores/peers';
import { batch, createEffect, createMemo, createSelector, createSignal, For, Match, onCleanup, Show, Switch, untrack } from 'solid-js';
import { createStore, reconcile, unwrap } from 'solid-js/store';
import { Transition, TransitionGroup } from 'solid-transition-group';
import { AddOption } from './AddOption';
import { PollMessageContentPropsContext } from './context';
import { AutoStartedConfetti, AvatarGroup, Explanation, GeoPreview, PollType, PollVotes } from './parts';
import { PollOption } from './PollOption';
import { getPollVoteRestrictionDisplayState, getPollVoteRestrictionText } from './pollVoteRestriction';
import { PollWebPageMedia } from './PollWebPageMedia';
import styles from './styles.module.scss';
import { usePollDerivedProps } from './usePollDerivedProps';
import { usePollMutations } from './usePollMutations';
import { usePollOptionsStore } from './usePollOptionsStore';
import { attachSpoilerOverlay, dataPollViewerIdx, hasSelectedCorrectAnswers } from './utils';
keepMe(ripple);
keepMe(dataPollViewerIdx);
export const PollMessageContent = (props) => {
    var _a, _b, _c, _d, _e, _f, _g, _h;
    attachHotClassName(props.element, styles.container);
    createEffect(() => {
        if (props.isOutgoing) {
            props.element.classList.add(styles.outgoing);
            onCleanup(() => {
                props.element.classList.remove(styles.outgoing);
            });
        }
    });
    // ----- Setup / external dependencies -----
    const { rootScope, AppMediaViewerStatic, appSidebarRight, AppPollResultsTab, TranslatableMessageTsx, DocumentTsx } = useHotReloadGuard();
    const { maxOptionLength } = useCreatePollLimits();
    const middleware = createMiddleware().get();
    // ----- Local state -----
    const [explanationToggled, setExplanationToggled] = createSignal(false);
    const [chosenIndexes, setChosenIndexes] = createSignal([]);
    const [canFooterBeClickable, setCanFooterBeClickable] = createSignal(false);
    const [isAddingNewOptionActive, setIsAddingNewOptionActive] = createSignal(false);
    const [newOption, setNewOption] = createStore({
        text: '',
        entities: []
    });
    const [descriptionElement, setDescriptionElement] = createSignal();
    const [isConfettiActive, setIsConfettiActive] = createSignal(false);
    const [highlightedIndexes, setHighlightedIndexes] = createSignal([]);
    const [slowHighlightedIndexes, setSlowHighlightedIndexes] = createSignal([]);
    const [serverVoteRestriction, setServerVoteRestriction] = createSignal();
    let inputField;
    let voteRestrictionExpiryTimeout;
    const elementByIndexMap = new Map();
    const appConfig = useAppConfig();
    const restrictionPeerId = createMemo(() => getPollVoteRestrictionPeerId(props.message));
    const restrictionPeer = usePeer(restrictionPeerId);
    const restrictionPeerName = createMemo(() => {
        const peer = restrictionPeer();
        return peer && peer._ !== 'user' ? peer.title : undefined;
    });
    const isInRestrictionChat = createMemo(() => {
        const peerId = restrictionPeerId();
        if (!(peerId === null || peerId === void 0 ? void 0 : peerId.isAnyChat()))
            return;
        const chat = restrictionPeer();
        if (!chat)
            return;
        if (chat._ === 'channelForbidden' ||
            chat._ === 'chatForbidden' ||
            chat._ === 'communityForbidden')
            return false;
        return !chat.pFlags.left && !(chat._ === 'chat' && chat.pFlags.deactivated);
    });
    const localVoteRestriction = createMemo(() => getPollVotePrecheckRestriction({
        subscribersOnly: !!props.poll.pFlags.subscribers_only,
        countriesIso2: props.poll.countries_iso2,
        isInChat: isInRestrictionChat(),
        phoneCountryIso2: appConfig.phone_country_iso2
    }));
    const knownVoteRestriction = createMemo(() => { var _a; return ((_a = serverVoteRestriction()) === null || _a === void 0 ? void 0 : _a.restriction) || localVoteRestriction(); });
    const activeVoteRestriction = createMemo(() => {
        var _a;
        return getActivePollVoteRestriction({
            restriction: knownVoteRestriction(),
            hasVoted: !!((_a = props.poll.chosenIndexes) === null || _a === void 0 ? void 0 : _a.length),
            closed: !!props.poll.pFlags.closed,
            creator: !!props.poll.pFlags.creator,
            isRegularMessage: isRegularPollMessage(props.message, props.isRegularSurface)
        });
    });
    const applyServerVoteRestriction = (state) => {
        self.clearTimeout(voteRestrictionExpiryTimeout);
        state = isPollVoteRestrictionActive(state) ? state : undefined;
        setServerVoteRestriction(state);
        if (state && isExpiringPollVoteRestriction(state.restriction)) {
            voteRestrictionExpiryTimeout = self.setTimeout(() => setServerVoteRestriction(), Math.max(0, state.updatedAt + POLL_VOTE_RESTRICTION_EXPIRY - Date.now()));
        }
    };
    const onVoteRestriction = (restriction) => {
        applyServerVoteRestriction(restriction ? { restriction, updatedAt: Date.now() } : undefined);
        if (restriction) {
            rootScope.managers.appPollsManager.setPollVoteRestriction(props.poll.id, restriction);
        }
    };
    const showVoteRestriction = (restriction) => {
        const { langPackKey, langPackArguments } = getPollVoteRestrictionText(props.poll, restriction, restrictionPeerName());
        toastNew({ langPackKey, langPackArguments, duration: 5000 });
    };
    let cleaned = false;
    rootScope.managers.appPollsManager.getPollVoteRestriction(props.poll.id).then((state) => {
        if (!cleaned)
            applyServerVoteRestriction(state);
    });
    subscribeOn(rootScope)('poll_vote_restriction', ({ pollId, state }) => {
        if (pollId === props.poll.id)
            applyServerVoteRestriction(state);
    });
    // ----- Poll options store & derived props -----
    const [pollOptions] = usePollOptionsStore({
        props,
        userId: rootScope.myId
    });
    const { question, descriptionText, descriptionEntities, allowMultipleAnswers, hasCorrectAnswer, showWhoVoted, closed, hideResults, closesAtTimestamp, votersCount, recentVoters, hasMediaInOptions, hasExplanation, hasSelectedSomething, isShowingResult, hasTypedNewOption, canShowAddOption, canShowCloseTimer, canShowViewResults, willFooterBeClickable, explanationPhoto, explanationVideo, explanationDocument, explanationGeo, explanationWebPage, descriptionPhoto, descriptionVideo, descriptionDocument, descriptionGeo, descriptionWebPage, getOverridenMessage, initialIdxFromShuffledIdx, getResultForOption, getPhotoForOption, getVideoForOption, getStickerForOption, getGeoForOption, getWebPageForOption } = usePollDerivedProps({
        props,
        pollOptions,
        chosenIndexes,
        newOptionText: () => newOption.text,
        activeVoteRestriction
    });
    const voteRestrictionDisplayState = createMemo(() => getPollVoteRestrictionDisplayState(activeVoteRestriction(), hideResults()));
    const isChecked = createSelector(chosenIndexes, (index, indices) => indices.includes(index));
    setCanFooterBeClickable(willFooterBeClickable());
    // ----- Mutations -----
    const resetInteractiveState = () => batch(() => {
        setChosenIndexes([]);
        setIsAddingNewOptionActive(false);
        setNewOption(reconcile({ text: '', entities: [] }));
        inputField === null || inputField === void 0 ? void 0 : inputField.setValueSilently('');
    });
    const { sendVoteMutation, wrappedSendVote, delayedSendVotePending, addOptionMutation, wrappedAddOption } = usePollMutations({
        getOverridenMessage,
        isShowingResult,
        initialIdxFromShuffledIdx,
        newOption,
        activeVoteRestriction,
        onVoteRestriction,
        showVoteRestriction,
        onSuccess: resetInteractiveState
    });
    createEffect(() => {
        if (activeVoteRestriction())
            untrack(resetInteractiveState);
    });
    // Make the footer unclickable immediately when there are pending requests
    const isFooterClickable = createMemo(() => { var _a; return canFooterBeClickable() && !sendVoteMutation.isPending() && !addOptionMutation.isPending() && ((_a = newOption.attachment) === null || _a === void 0 ? void 0 : _a.type) !== 'pending'; });
    // ----- Media viewer payload -----
    const mediaViewerPayload = createMemo(() => {
        let idxSeed = 0;
        const media = [];
        const indexes = {
            options: new Map()
        };
        if (descriptionPhoto() || descriptionVideo()) {
            media.push(descriptionPhoto() || descriptionVideo());
            indexes.description = idxSeed++;
        }
        if (explanationPhoto() || explanationVideo()) {
            media.push(explanationPhoto() || explanationVideo());
            indexes.explanation = idxSeed++;
        }
        props.poll.answers.forEach((option, idx) => {
            const photo = getPhotoForOption(idx);
            const video = getVideoForOption(idx);
            if (photo || video) {
                media.push(photo || video);
                indexes.options.set(idx, idxSeed++);
            }
        });
        return { media, indexes };
    });
    // ----- Event handlers -----
    const handleToggle = (index) => {
        const restriction = activeVoteRestriction();
        if (restriction) {
            showVoteRestriction(restriction);
            return;
        }
        if (!allowMultipleAnswers()) {
            wrappedSendVote([index]);
            return;
        }
        setChosenIndexes(prev => {
            if (prev.includes(index)) {
                return prev.filter(i => i !== index);
            }
            else {
                return [...prev, index];
            }
        });
    };
    const handleNewOptionChanged = (values) => batch(() => {
        var _a, _b;
        const previousAttachment = unwrap(newOption.attachment);
        let nextAttachment = 'attachment' in values ? values.attachment : previousAttachment;
        const hasTextUpdate = 'text' in values && 'entities' in values;
        const sliced = hasTextUpdate ?
            sliceTextWithEntities((_a = values.text) !== null && _a !== void 0 ? _a : '', (_b = values.entities) !== null && _b !== void 0 ? _b : [], 0, maxOptionLength()) :
            undefined;
        if (sliced && !sliced.text)
            nextAttachment = undefined;
        if (previousAttachment !== nextAttachment)
            setNewOption({ attachment: nextAttachment });
        if (!sliced)
            return;
        setNewOption(sliced.text ? sliced : Object.assign(Object.assign({}, sliced), { attachment: undefined }));
        if (sliced.text.length < (inputField === null || inputField === void 0 ? void 0 : inputField.value.length)) {
            inputField === null || inputField === void 0 ? void 0 : inputField.setValueSilently(wrapDraftText(sliced.text, { entities: sliced.entities, middleware }));
            setCaretAtEnd(inputField === null || inputField === void 0 ? void 0 : inputField.input);
        }
    });
    onCleanup(() => {
        cleaned = true;
        self.clearTimeout(voteRestrictionExpiryTimeout);
    });
    const openViewResults = () => {
        if (!appSidebarRight.isTabExists(AppPollResultsTab)) {
            appSidebarRight.createTab(AppPollResultsTab).open(getOverridenMessage());
        }
        else {
            appSidebarRight.toggleSidebar(true);
        }
    };
    const onFooterClick = wrapAsyncClickHandler(() => __awaiter(void 0, void 0, void 0, function* () {
        if (canShowViewResults())
            openViewResults();
        else if (hasSelectedSomething())
            yield sendVoteMutation.mutateAsync(chosenIndexes());
        else if (hasTypedNewOption())
            yield wrappedAddOption();
    }));
    // ----- Effects & subscriptions -----
    subscribeOn(rootScope)('poll_update', ({ poll, results }) => {
        if (poll.id !== props.poll.id)
            return;
        props.poll = poll;
        props.results = results;
        if (poll.pFlags.quiz && hasSelectedCorrectAnswers(poll)) {
            setIsConfettiActive(true);
        }
    });
    createEffect(() => {
        if (!descriptionElement())
            return;
        attachSpoilerOverlay(descriptionElement(), props);
    });
    // ----- Imperative controls -----
    props.controls.openMediaViewer = (idx) => {
        const getTarget = (idx) => {
            var _a;
            return ({
                media: mediaViewerPayload().media[idx],
                element: (_a = elementByIndexMap.get(idx)) === null || _a === void 0 ? void 0 : _a.querySelector('.media-video, .media-photo'),
                fromId: props.message.fromId,
                timestamp: props.message.date,
                peerId: props.message.peerId,
                mid: props.message.mid
            });
        };
        new AppMediaViewerStatic().openMedia(Object.assign({ allTargets: mediaViewerPayload().media.map((_, idx) => getTarget(idx)), index: idx, fromRight: 0 }, getTarget(idx)));
    };
    let highlightedTimeout;
    props.controls.highlightAnswer = (idx) => {
        self.clearTimeout(highlightedTimeout);
        setSlowHighlightedIndexes([]);
        if (typeof idx === 'number') {
            setHighlightedIndexes([idx]);
        }
        else {
            setHighlightedIndexes([]);
        }
    };
    props.controls.highlightAnswerWithTimeout = (idx, timeout) => {
        self.clearTimeout(highlightedTimeout);
        setSlowHighlightedIndexes([idx]);
        highlightedTimeout = self.setTimeout(() => setSlowHighlightedIndexes([]), timeout);
    };
    return (<PollMessageContentPropsContext.Provider value={props}>
        <Show when={isConfettiActive()}>
          <AutoStartedConfetti onEnd={() => setIsConfettiActive(false)}/>
        </Show>
        <Show when={descriptionWebPage()} keyed>
          {(webPage) => (<PollWebPageMedia class={styles.pollDescriptionWebPage} compact={false} webPage={webPage}/>)}
        </Show>
        <Show when={descriptionPhoto() || descriptionVideo() || descriptionGeo()}>
          <div class={styles.pollDescriptionMediaWrapper}>
            <div class={styles.pollDescriptionMedia} use:dataPollViewerIdx={[mediaViewerPayload().indexes.description, elementByIndexMap]}>
              <Switch>
                <Match when={descriptionPhoto()}>
                  <PhotoTsx photo={descriptionPhoto()} loadPromises={unwrap(props.loadPromises)} autoDownloadSize={(_a = props.autoDownload) === null || _a === void 0 ? void 0 : _a.photo} lazyLoadQueue={unwrap(props.lazyLoadQueue)} uploadingFileName={(_b = props.uploadingFileNames) === null || _b === void 0 ? void 0 : _b.description}/>
                </Match>
                <Match when={descriptionVideo()}>
                  <VideoTsx doc={descriptionVideo()} loadPromises={unwrap(props.loadPromises)} group={props.animationGroup} autoDownload={unwrap(props.autoDownload)} boxWidth={mediaSizes.active.regular.width} boxHeight={mediaSizes.active.regular.height} withPreview lazyLoadQueue={unwrap(props.lazyLoadQueue) || undefined} observer={unwrap(props.observer)} uploadingFileName={(_c = props.uploadingFileNames) === null || _c === void 0 ? void 0 : _c.description}/>
                </Match>
                <Match when={descriptionGeo()}>
                  <GeoPreview class={styles.geo} geo={descriptionGeo()}/>
                </Match>
              </Switch>
            </div>
          </div>
        </Show>
        <Show when={descriptionDocument() && !descriptionPhoto() && !descriptionVideo()}>
          <div class={styles.pollDocumentWrapper}>
            <DocumentTsx message={props.message} doc={descriptionDocument()} slot={0.1} loadPromises={unwrap(props.loadPromises)} lazyLoadQueue={unwrap(props.lazyLoadQueue) || undefined} autoDownloadSize={(_d = props.autoDownload) === null || _d === void 0 ? void 0 : _d.file} sizeType='documentName' canTranscribeVoice={false} uploadingFileName={(_e = props.uploadingFileNames) === null || _e === void 0 ? void 0 : _e.description}/>
          </div>
        </Show>
        <Show when={descriptionText()}>
          <div ref={setDescriptionElement} class={styles.description}>
            <TranslatableMessageTsx peerId={props.peerId} textWithEntities={{ _: 'textWithEntities', text: descriptionText(), entities: unwrap(descriptionEntities()) }} richTextOptions={{ middleware: createMiddleware().get(), loadPromises: unwrap(props.loadPromises) }}/>
          </div>
        </Show>
        <div class={styles.header}>
          <div class={styles.headerTitleContainer}>
            <div class={styles.headerTitle}>
              <TranslatableMessageTsx peerId={props.peerId} textWithEntities={unwrap(question())} richTextOptions={{ middleware, loadPromises: unwrap(props.loadPromises) }}/>
            </div>
            <div class={styles.headerSubtitle}>
              <PollType closed={closed()} hasCorrectAnswer={hasCorrectAnswer()} showWhoVoted={showWhoVoted()}/>
              <Transition name='fade-2'>
                <Show when={isShowingResult() && recentVoters().length > 0}>
                  <AvatarGroup peerIds={recentVoters()}/>
                </Show>
              </Transition>
            </div>
          </div>

          <Show when={hasExplanation()}>
            <ButtonIconTsx icon='lamp' onClick={() => setExplanationToggled(p => !p)}/>
          </Show>
        </div>

        <Show when={explanationToggled()}>
          <Explanation text={(_f = props.results) === null || _f === void 0 ? void 0 : _f.solution} entities={(_g = props.results) === null || _g === void 0 ? void 0 : _g.solution_entities} photo={explanationPhoto()} video={explanationVideo()} document={explanationDocument()} geo={explanationGeo()} webPage={explanationWebPage()} pollViewerPayload={[mediaViewerPayload().indexes.explanation, elementByIndexMap]}/>
        </Show>

        <TransitionGroup name='fade-2' moveClass='t-move'>
          <For each={pollOptions}>
            {(option, index) => {
            var _a, _b;
            const initialIdx = createMemo(() => initialIdxFromShuffledIdx(index()));
            return (<PollOption text={option.text} withMedia={hasMediaInOptions()} photo={getPhotoForOption(initialIdx())} video={getVideoForOption(initialIdx())} sticker={getStickerForOption(initialIdx())} geo={getGeoForOption(initialIdx())} webPage={getWebPageForOption(initialIdx())} allowMultipleAnswers={allowMultipleAnswers()} hasCorrectAnswer={hasCorrectAnswer()} checked={isChecked(index())} onToggle={() => handleToggle(index())} pollViewerPayload={[mediaViewerPayload().indexes.options.get(initialIdx()), elementByIndexMap]} initialIdx={initialIdx()} result={getResultForOption(initialIdx())} voteRestricted={!!activeVoteRestriction()} isPendingVote={delayedSendVotePending()} hideResults={hideResults()} highlighted={highlightedIndexes().includes(initialIdx())} slowHighlighted={slowHighlightedIndexes().includes(initialIdx())} uploadingFileName={(_b = (_a = props.uploadingFileNames) === null || _a === void 0 ? void 0 : _a.answers) === null || _b === void 0 ? void 0 : _b[initialIdx()]}/>);
        }}
          </For>
        </TransitionGroup>

        <Show when={canShowAddOption()}>
          <div style={{ overflow: 'hidden' }}>
            <AddOption inputFieldRef={(value) => void (inputField = value)} value={newOption.text} attachment={newOption.attachment} onPartialChange={handleNewOptionChanged} onEnter={wrappedAddOption} active={isAddingNewOptionActive()} onActiveChange={setIsAddingNewOptionActive} isPending={addOptionMutation.isPending()}/>
          </div>
        </Show>

        <Space amount='0.25rem'/>
        <div class={styles.footer}>
          <div class={styles.footerButton} classList={{
            [styles.clickable]: isFooterClickable(),
            [styles.outgoing]: props.isOutgoing
        }} use:ripple={isFooterClickable()} onClick={onFooterClick}>
            <Transition name='fade-2' mode='outin' onAfterExit={() => {
            setCanFooterBeClickable(willFooterBeClickable());
        }}>
              <Switch>
                <Match when={voteRestrictionDisplayState().showVotersCount}>
                  <PollVotes votersCount={votersCount()} closed={closed()} hasCorrectAnswer={hasCorrectAnswer()} showWhoVoted={showWhoVoted()}/>
                </Match>
                <Match when={canShowViewResults()}>
                  <I18nTsx key='Chat.Poll.ViewVotes' args={(_h = votersCount()) === null || _h === void 0 ? void 0 : _h.toString()}/>
                </Match>
                <Match when={hasSelectedSomething()}>
                  <I18nTsx key='Chat.Poll.SubmitVote'/>
                </Match>
                <Match when={hasTypedNewOption() && !isShowingResult()}>
                  <I18nTsx key='Save'/>
                </Match>
                <Match when={isShowingResult()}>
                  <PollVotes votersCount={votersCount()} closed={closed()} hasCorrectAnswer={hasCorrectAnswer()} showWhoVoted={showWhoVoted()}/>
                </Match>
                <Match when>
                  <I18nTsx key='Chat.Poll.SelectAnOption'/>
                </Match>
              </Switch>
            </Transition>
          </div>
        </div>

        <Show when={canShowCloseTimer()}>
          <div class={styles.timer}>
            <RemainingTime finishTimestamp={closesAtTimestamp()}>
              {(time) => <I18nTsx key='Chat.Poll.EndsIn' args={[time()]}/>}
            </RemainingTime>
          </div>
        </Show>

        <Space amount='1rem'/>
      </PollMessageContentPropsContext.Provider>);
};
