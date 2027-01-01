import input from '../model/input';
import messageModel from '../model/message';
import {MessageActionKind, SearchFilterKind} from '@backend/model';

export function createCallHistoryRequest(offsetId = 0, limit = 20) {
  return {
    peer: input.emptyPeer(),
    q: '',
    filter: input.searchFilter(SearchFilterKind.PHONE_CALLS),
    min_date: 0,
    max_date: 0,
    offset_id: offsetId,
    add_offset: 0,
    limit,
    max_id: 0,
    min_id: 0,
    hash: 0
  };
}

function isCallHistoryMessage(message) {
  return messageModel.isService(message) &&
    messageModel.actionKind(message.action) === MessageActionKind.PHONE_CALL;
}

export function projectCallHistoryResult(result) {
  const rawMessages = messageModel.isMessagesNotModified(result) ? [] : result.messages;
  const nextOffsetId = rawMessages.length ? rawMessages[rawMessages.length - 1].id : undefined;

  return {
    messages: rawMessages.filter(isCallHistoryMessage),
    isEnd: messageModel.isMessagesComplete(result) || !rawMessages.length,
    nextOffsetId
  };
}
