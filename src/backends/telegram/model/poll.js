import {
  getActivePollVoteRestriction,
  getPollVoteRestrictionPeerId,
  isExpiringPollVoteRestriction,
  isPollVoteRestrictionActive,
  isRegularPollMessage,
  parsePollVoteRestrictionError,
  POLL_VOTE_RESTRICTION_EXPIRY
} from '@appManagers/utils/polls/pollVoteRestriction';
import {EMPTY_LIST, refPeerId} from './values';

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
  answerAuthor: (answer) => refPeerId(answer?.added_by),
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
  parseVoteRestrictionError: (error) => parsePollVoteRestrictionError(error?.type),
  voteRestrictionExpiryMs: () => POLL_VOTE_RESTRICTION_EXPIRY,
  closesAt: (poll) => poll?.close_date,
  allowedCountries: (poll) => poll?.countries_iso2 || EMPTY_LIST,
  totalVoters: (results) => results?.total_voters,
  recentVoterPeerIds: (results) => (results?.recent_voters || EMPTY_LIST).map(refPeerId),
  solution: (results) => (results?.solution || results?.solution_media ? {
    text: results.solution,
    entities: results.solution_entities,
    media: results.solution_media
  } : undefined),
  attachedMedia: (media) => media?.attached_media
});
