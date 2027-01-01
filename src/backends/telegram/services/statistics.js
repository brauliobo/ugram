import {refPeerId} from '../model/values';
import {createManagerService} from '../transport';

function publicForwards({count, forwards, next_offset}) {
  return {
    count,
    next: next_offset,
    items: forwards.map(({message, story, peer}) => message ?
      {peerId: message.peerId, messageId: message.mid, date: message.date} :
      {peerId: refPeerId(peer), storyId: story.id, date: story.date})
  };
}

export const statisticsBindings = Object.freeze({
  getBroadcastStats: ['appStatisticsManager', 'getBroadcastStats'],
  getMegagroupStats: ['appStatisticsManager', 'getMegagroupStats'],
  getPublicForwards: ['appStatisticsManager', 'getMessagePublicForwards', undefined, publicForwards],
  getMessageStats: ['appStatisticsManager', 'getMessageStats'],
  getPollStats: ['appStatisticsManager', 'getPollStats'],
  getStoryForwards: ['appStatisticsManager', 'getStoryPublicForwards',
    ({peerId, storyId, offset}) => [{peerId, id: storyId, offset, limit: 30}],
    result => ({
      nextOffset: result.next_offset,
      entries: result.forwards.map(({peer, story, message}) => story ?
        {peerId: refPeerId(peer), story} :
        {peerId: message.peerId, messageId: message.mid, text: message.message})
    })
  ],
  getStoryStats: ['appStatisticsManager', 'getStoryStats'],
  loadAsyncGraph: ['appStatisticsManager', 'loadAsyncGraph', ({token, zoomX, internal}) => [token, zoomX, internal]]
});

export function createStatisticsService(context) {
  return createManagerService(statisticsBindings, context);
}
