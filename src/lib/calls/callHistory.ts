import type {MessagesSearch} from '@layer';

export function createCallHistoryRequest(offsetId = 0, limit = 20): MessagesSearch {
  return {
    peer: {_: 'inputPeerEmpty'},
    q: '',
    filter: {_: 'inputMessagesFilterPhoneCalls', pFlags: {}},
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
