import {createManagerService, invokeTelegramManager} from '../transport';

export const threadsBindings = Object.freeze({
  getDiscussion: ['appMessagesManager', 'getDiscussionMessage'],
  getNextUnreadMention: ['appMessagesManager', 'goToNextMention'],
  markMentionsRead: ['appMessagesManager', 'readMentions', ({peerId, threadId, isReaction, isPollVote}) => [peerId, threadId, isReaction, isPollVote]],
  subscribeReplies: ['appMessagesManager', 'subscribeRepliesThread']
});

export function createThreadsService(context) {
  return Object.assign(createManagerService(threadsBindings, context), {
    getMessageWithReplies({message, comments}) {
      const method = comments ? 'getMessageWithCommentReplies' : 'getMessageWithReplies';
      return invokeTelegramManager('appMessagesManager', method, [message], context);
    }
  });
}
