import {
  getActivePollVoteRestriction,
  getPollVoteRestrictionPeerId,
  isExpiringPollVoteRestriction,
  isPollVoteRestrictionActive,
  isRegularPollMessage,
  parsePollVoteRestrictionError,
  POLL_VOTE_RESTRICTION_EXPIRY
} from '@appManagers/utils/polls/pollVoteRestriction';

export default Object.freeze({
  isClosed: (poll) => !!poll?.pFlags?.closed,
  isPublicVoters: (poll) => !!poll?.pFlags?.public_voters,
  isMultipleChoice: (poll) => !!poll?.pFlags?.multiple_choice,
  isQuiz: (poll) => !!poll?.pFlags?.quiz,
  isCreator: (poll) => !!poll?.pFlags?.creator,
  isOpenAnswers: (poll) => !!poll?.pFlags?.open_answers,
  isRevotingDisabled: (poll) => !!poll?.pFlags?.revoting_disabled,
  isShuffleAnswers: (poll) => !!poll?.pFlags?.shuffle_answers,
  isHideResultsUntilClose: (poll) => !!poll?.pFlags?.hide_results_until_close,
  isSubscribersOnly: (poll) => !!poll?.pFlags?.subscribers_only,
  isPollAnswer: (entity) => entity?._ === 'pollAnswer',
  canViewResultsStats: (results) => !!results?.pFlags?.can_view_stats,
  voteRestrictionPeerId: (msg) => (msg ? getPollVoteRestrictionPeerId(msg) : undefined),
  isRegularPollMessage: (msg, isRegularSurface) => !!(msg && isRegularPollMessage(msg, isRegularSurface)),
  buildPollMedia: (media, poll, results) => ({
    ...media,
    _: 'messageMediaPoll',
    poll,
    results
  }),
  activeVoteRestriction: (options) => getActivePollVoteRestriction(options),
  isExpiringVoteRestriction: (restriction) => !!isExpiringPollVoteRestriction(restriction),
  isVoteRestrictionActive: (state, now) => !!isPollVoteRestrictionActive(state, now),
  parseVoteRestrictionError: (errorType) => parsePollVoteRestrictionError(errorType),
  voteRestrictionExpiryMs: () => POLL_VOTE_RESTRICTION_EXPIRY
});
