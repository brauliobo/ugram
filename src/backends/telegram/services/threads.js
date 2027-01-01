import {createManagerService} from '../transport';

export const threadsBindings = Object.freeze({
  getDiscussion: ['appMessagesManager', 'getDiscussionMessage'],
  getNextUnreadMention: ['appMessagesManager', 'goToNextMention'],
  markMentionsRead: ['appMessagesManager', 'readMentions', ({peerId, threadId, isReaction, isPollVote}) => [peerId, threadId, isReaction, isPollVote]],
  subscribeReplies: ['appMessagesManager', 'subscribeRepliesThread']
});

export function createThreadsService(context) {
  return createManagerService(threadsBindings, context);
}
