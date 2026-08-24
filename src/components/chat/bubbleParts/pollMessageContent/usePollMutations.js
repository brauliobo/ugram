var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createDelayed } from '@helpers/solid/createDelayed';
import { createMutation } from '@helpers/solid/createMutation';
import { wrapAsyncClickHandler } from '@helpers/wrapAsyncClickHandler';
import { parsePollVoteRestrictionError } from '@appManagers/utils/polls/pollVoteRestriction';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import { unwrap } from 'solid-js/store';
/**
 * Encapsulates the vote / add-option requests fired by the poll footer.
 */
export function usePollMutations({ getOverridenMessage, isShowingResult, initialIdxFromShuffledIdx, newOption, activeVoteRestriction, onVoteRestriction, showVoteRestriction, onSuccess }) {
    const { rootScope } = useHotReloadGuard();
    const sendVoteMutation = createMutation((indexes) => __awaiter(this, void 0, void 0, function* () {
        var _a;
        if (isShowingResult() || !indexes.length)
            return;
        const message = getOverridenMessage();
        if (((_a = message.media) === null || _a === void 0 ? void 0 : _a._) !== 'messageMediaPoll')
            return;
        const restriction = activeVoteRestriction();
        if (restriction) {
            showVoteRestriction(restriction);
            return;
        }
        const optionIndexes = indexes.map(initialIdxFromShuffledIdx).filter(idx => idx !== -1);
        try {
            yield rootScope.managers.appPollsManager.sendVote(message, optionIndexes);
        }
        catch (error) {
            const restriction = parsePollVoteRestrictionError(error === null || error === void 0 ? void 0 : error.type);
            if (!restriction)
                throw error;
            onVoteRestriction(restriction);
            const activeRestriction = activeVoteRestriction();
            if (activeRestriction)
                showVoteRestriction(activeRestriction);
            return;
        }
        onVoteRestriction();
        onSuccess();
    }));
    const wrappedSendVote = wrapAsyncClickHandler(sendVoteMutation.mutateAsync);
    // In case the vote is sent immediately, we delay the pending state to avoid showing the spinner too soon
    const delayedSendVotePending = createDelayed(sendVoteMutation.isPending, false, value => value ? 100 : -1);
    const addOptionMutation = createMutation(() => __awaiter(this, void 0, void 0, function* () {
        const { text, entities, attachment } = unwrap(newOption);
        if (isShowingResult() || !text || (attachment === null || attachment === void 0 ? void 0 : attachment.type) === 'pending')
            return;
        const restriction = activeVoteRestriction();
        if (restriction) {
            showVoteRestriction(restriction);
            return;
        }
        try {
            yield rootScope.managers.appPollsManager.addPollAnswer(getOverridenMessage(), {
                _: 'textWithEntities',
                text,
                entities
            }, attachment);
        }
        catch (error) {
            const restriction = parsePollVoteRestrictionError(error === null || error === void 0 ? void 0 : error.type);
            if (!restriction)
                throw error;
            onVoteRestriction(restriction);
            const activeRestriction = activeVoteRestriction();
            if (activeRestriction)
                showVoteRestriction(activeRestriction);
            return;
        }
        onSuccess();
    }));
    const wrappedAddOption = wrapAsyncClickHandler(addOptionMutation.mutateAsync);
    return {
        sendVoteMutation,
        wrappedSendVote,
        delayedSendVotePending,
        addOptionMutation,
        wrappedAddOption
    };
}
