import { useCreatePollLimits } from '@components/popups/createPoll/useCreatePollLimits';
import compareUint8Arrays from '@helpers/bytes/compareUint8Arrays';
import getPeerId from '@lib/appManagers/utils/peers/getPeerId';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import { createMemo, createResource } from 'solid-js';
import { unwrap } from 'solid-js/store';
import { getRoundedPercentsFromResults } from './roundPercents';
import { shouldShufflePollOptions } from './shuffle';
import { getPollVoteRestrictionDisplayState } from './pollVoteRestriction';
const getPhoto = (media) => {
    var _a;
    return (media === null || media === void 0 ? void 0 : media._) === 'messageMediaPhoto' && ((_a = media.photo) === null || _a === void 0 ? void 0 : _a._) === 'photo' ? unwrap(media.photo) : undefined;
};
const getVideoDocument = (media) => {
    var _a;
    return (media === null || media === void 0 ? void 0 : media._) === 'messageMediaDocument' &&
        ((_a = media.document) === null || _a === void 0 ? void 0 : _a._) === 'document' && ['video', 'gif'].includes(media.document.type) ?
        unwrap(media.document) :
        undefined;
};
const getStickerMedia = (media) => {
    var _a;
    if ((media === null || media === void 0 ? void 0 : media._) === 'messageMediaDocument' && ((_a = media.document) === null || _a === void 0 ? void 0 : _a._) === 'document' && media.document.sticker) {
        return { media: unwrap(media), document: unwrap(media.document) };
    }
};
const getDocument = (media) => {
    var _a;
    return (media === null || media === void 0 ? void 0 : media._) === 'messageMediaDocument' && ((_a = media.document) === null || _a === void 0 ? void 0 : _a._) === 'document' ? unwrap(media.document) : undefined;
};
const getGeo = (media) => {
    return (media === null || media === void 0 ? void 0 : media._) === 'messageMediaGeo' || (media === null || media === void 0 ? void 0 : media._) === 'messageMediaVenue' ? unwrap(media) : undefined;
};
const getWebPageMedia = (media) => {
    var _a;
    if ((media === null || media === void 0 ? void 0 : media._) !== 'messageMediaWebPage' || !media.webpage || media.webpage._ === 'webPageNotModified')
        return;
    const webpage = unwrap(media.webpage);
    if (!webpage.url && webpage._ !== 'webPagePending')
        return;
    return {
        media: unwrap(media),
        webpage,
        url: webpage.url,
        photo: webpage._ === 'webPage' && ((_a = webpage.photo) === null || _a === void 0 ? void 0 : _a._) === 'photo' ? unwrap(webpage.photo) : undefined
    };
};
/**
 * Returns the various memos derived from the poll props plus helper
 * functions (`getOverridenMessage`, `getResultForOption`, ...).
 */
export function usePollDerivedProps({ props, pollOptions, chosenIndexes, newOptionText, activeVoteRestriction }) {
    const { rootScope } = useHotReloadGuard();
    const { maxOptions } = useCreatePollLimits();
    const [timeOffset] = createResource(() => rootScope.managers.timeManager.getServerTimeOffset());
    const question = () => props.poll.question;
    const descriptionText = () => props.message.message;
    const descriptionEntities = () => props.message.entities;
    const allowAddingOptions = createMemo(() => !!props.poll.pFlags.open_answers);
    const allowMultipleAnswers = createMemo(() => !!props.poll.pFlags.multiple_choice);
    const hasCorrectAnswer = createMemo(() => !!props.poll.pFlags.quiz);
    const shuffleOptions = createMemo(() => shouldShufflePollOptions(props.poll));
    const showWhoVoted = createMemo(() => !!props.poll.pFlags.public_voters);
    const closed = createMemo(() => !!props.poll.pFlags.closed);
    const hideResults = createMemo(() => !!props.poll.pFlags.hide_results_until_close && !closed() && !props.poll.pFlags.creator);
    const closesAtTimestamp = createMemo(() => timeOffset.state === 'ready' ? props.poll.close_date - timeOffset() : 0);
    const votersCount = createMemo(() => { var _a, _b; return (_b = (_a = props.results) === null || _a === void 0 ? void 0 : _a.total_voters) !== null && _b !== void 0 ? _b : 0; });
    const recentVoters = createMemo(() => { var _a, _b, _c; return (_c = (_b = (_a = props.results) === null || _a === void 0 ? void 0 : _a.recent_voters) === null || _b === void 0 ? void 0 : _b.map(peer => getPeerId(peer))) !== null && _c !== void 0 ? _c : []; });
    const roundedPercents = createMemo(() => getRoundedPercentsFromResults(props.results));
    const hasMediaInOptions = createMemo(() => props.poll.answers.some(a => !!getPhoto(a.media) || !!getStickerMedia(a.media) || !!getGeo(a.media) || !!getVideoDocument(a.media) || !!getWebPageMedia(a.media)));
    const isShowingResult = createMemo(() => {
        var _a;
        return !!((_a = props.poll.chosenIndexes) === null || _a === void 0 ? void 0 : _a.length) ||
            props.poll.pFlags.closed ||
            getPollVoteRestrictionDisplayState(activeVoteRestriction(), hideResults()).forceResults;
    });
    const hasExplanation = createMemo(() => isShowingResult() && (!!props.results.solution || !!props.results.solution_media));
    const hasSelectedSomething = createMemo(() => chosenIndexes().length > 0);
    const hasTypedNewOption = createMemo(() => newOptionText().length > 0);
    const canShowAddOption = createMemo(() => allowAddingOptions() && !isShowingResult() && !activeVoteRestriction() && pollOptions.length < maxOptions());
    const canShowCloseTimer = createMemo(() => !props.poll.pFlags.closed && !!closesAtTimestamp() && closesAtTimestamp() > new Date().getTime() / 1000);
    const canShowViewResults = createMemo(() => {
        var _a;
        return !activeVoteRestriction() &&
            showWhoVoted() &&
            !!((_a = props.results.results) === null || _a === void 0 ? void 0 : _a.some(r => !!r.voters)) &&
            isShowingResult();
    });
    // The footer will have the clickable classname added/removed only after the out animation has finished
    const willFooterBeClickable = createMemo(() => canShowViewResults() ||
        (!activeVoteRestriction() && (hasSelectedSomething() || hasTypedNewOption())));
    const getOverridenMessage = () => (Object.assign(Object.assign({}, unwrap(props.message)), { media: Object.assign(Object.assign({ _: 'messageMediaPoll' }, unwrap(props.media)), { 
            // On poll_update, only the poll and results are updated, not the message itself
            poll: unwrap(props.poll), results: unwrap(props.results) }) }));
    const explanationPhoto = createMemo(() => getPhoto(props.results.solution_media));
    const explanationVideo = createMemo(() => getVideoDocument(props.results.solution_media));
    const explanationDocument = createMemo(() => !getVideoDocument(props.results.solution_media) ? getDocument(props.results.solution_media) : undefined);
    const explanationGeo = createMemo(() => getGeo(props.results.solution_media));
    const explanationWebPage = createMemo(() => getWebPageMedia(props.results.solution_media));
    const descriptionPhoto = createMemo(() => getPhoto(props.media.attached_media));
    const descriptionVideo = createMemo(() => getVideoDocument(props.media.attached_media));
    const descriptionDocument = createMemo(() => !getVideoDocument(props.media.attached_media) ? getDocument(props.media.attached_media) : undefined);
    const descriptionGeo = createMemo(() => getGeo(props.media.attached_media));
    const descriptionWebPage = createMemo(() => getWebPageMedia(props.media.attached_media));
    const initialIdxFromShuffledIdx = (idx) => {
        var _a;
        const shuffledOption = (_a = pollOptions[idx]) === null || _a === void 0 ? void 0 : _a.option;
        return props.poll.answers.findIndex(other => other._ === 'pollAnswer' &&
            other.option &&
            shuffledOption &&
            compareUint8Arrays(other.option, shuffledOption));
    };
    const getResultForOption = (initialIdx) => {
        var _a, _b, _c, _d, _e, _f, _g, _h, _j;
        if (!isShowingResult())
            return undefined;
        const result = (_b = (_a = props.results) === null || _a === void 0 ? void 0 : _a.results) === null || _b === void 0 ? void 0 : _b[initialIdx];
        return {
            correct: (_d = (_c = props.poll.correctIndexes) === null || _c === void 0 ? void 0 : _c.includes(initialIdx)) !== null && _d !== void 0 ? _d : false,
            chosen: (_f = (_e = props.poll.chosenIndexes) === null || _e === void 0 ? void 0 : _e.includes(initialIdx)) !== null && _f !== void 0 ? _f : false,
            percent: roundedPercents()[initialIdx],
            voters: (_g = result === null || result === void 0 ? void 0 : result.voters) !== null && _g !== void 0 ? _g : 0,
            peerIds: (_j = (_h = result === null || result === void 0 ? void 0 : result.recent_voters) === null || _h === void 0 ? void 0 : _h.map(peer => getPeerId(peer))) !== null && _j !== void 0 ? _j : []
        };
    };
    const getPhotoForOption = (initialIdx) => { var _a; return getPhoto((_a = props.poll.answers[initialIdx]) === null || _a === void 0 ? void 0 : _a.media); };
    const getVideoForOption = (initialIdx) => { var _a; return getVideoDocument((_a = props.poll.answers[initialIdx]) === null || _a === void 0 ? void 0 : _a.media); };
    const getStickerForOption = (initialIdx) => { var _a; return getStickerMedia((_a = props.poll.answers[initialIdx]) === null || _a === void 0 ? void 0 : _a.media); };
    const getGeoForOption = (initialIdx) => { var _a; return getGeo((_a = props.poll.answers[initialIdx]) === null || _a === void 0 ? void 0 : _a.media); };
    const getWebPageForOption = (initialIdx) => { var _a; return getWebPageMedia((_a = props.poll.answers[initialIdx]) === null || _a === void 0 ? void 0 : _a.media); };
    return {
        question,
        descriptionText,
        descriptionEntities,
        allowAddingOptions,
        allowMultipleAnswers,
        hasCorrectAnswer,
        shuffleOptions,
        showWhoVoted,
        closed,
        hideResults,
        closesAtTimestamp,
        votersCount,
        recentVoters,
        roundedPercents,
        hasMediaInOptions,
        hasExplanation,
        hasSelectedSomething,
        isShowingResult,
        hasTypedNewOption,
        canShowAddOption,
        canShowCloseTimer,
        canShowViewResults,
        willFooterBeClickable,
        explanationPhoto,
        explanationVideo,
        explanationDocument,
        explanationGeo,
        explanationWebPage,
        descriptionPhoto,
        descriptionVideo,
        descriptionDocument,
        descriptionGeo,
        descriptionWebPage,
        getPhoto,
        getOverridenMessage,
        initialIdxFromShuffledIdx,
        getResultForOption,
        getPhotoForOption,
        getVideoForOption,
        getStickerForOption,
        getGeoForOption,
        getWebPageForOption
    };
}
