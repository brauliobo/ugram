import { isRegularPollMessage } from '@appManagers/utils/polls/pollVoteRestriction';
export function canViewPollStatistics(message, isRegularSurface = true) {
    var _a;
    return (message === null || message === void 0 ? void 0 : message._) === 'message' &&
        ((_a = message.media) === null || _a === void 0 ? void 0 : _a._) === 'messageMediaPoll' &&
        !!message.media.results.pFlags.can_view_stats &&
        !message.pFlags.is_outgoing &&
        isRegularPollMessage(message, isRegularSurface);
}
