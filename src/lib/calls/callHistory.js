import backend from '@backend';
import {MessageActionKind, SearchFilterKind} from '@backend/model';

export function createCallHistoryRequest(offsetId = 0, limit = 20) {
    return {
        peer: backend.model.input.emptyPeer(),
        q: '',
        filter: backend.model.input.searchFilter(SearchFilterKind.PHONE_CALLS),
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

export function isCallHistoryMessage(message) {
  return backend.model.message.isService(message) &&
    backend.model.message.actionKind(message.action) === MessageActionKind.PHONE_CALL;
}

export function projectCallHistoryResult(result) {
  const rawMessages = backend.model.message.isMessagesNotModified(result) ? [] : result.messages;
  const nextOffsetId = rawMessages.length ? rawMessages[rawMessages.length - 1].id : undefined;

  return {
    messages: rawMessages.filter(isCallHistoryMessage),
    isEnd: backend.model.message.isMessagesComplete(result) || !rawMessages.length,
    nextOffsetId
  };
}
