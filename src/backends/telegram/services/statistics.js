import {refPeerId} from '../model/values';
import {createManagerService} from '../transport';

export const statisticsBindings = Object.freeze({
  getBroadcastStats: ['appStatisticsManager', 'getBroadcastStats'],
  getMegagroupStats: ['appStatisticsManager', 'getMegagroupStats'],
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
