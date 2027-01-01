import getPeerId from '@appManagers/utils/peers/getPeerId';
import {createManagerService} from '../transport';

function publicForwards({count, forwards, next_offset}) {
  return {
    count,
    next: next_offset,
    items: forwards.map(({message, story, peer}) => message ?
      {peerId: message.peerId, messageId: message.mid, date: message.date} :
      {peerId: getPeerId(peer), storyId: story.id, date: story.date})
  };
}

export const statisticsBindings = Object.freeze({
  getBroadcastStats: ['appStatisticsManager', 'getBroadcastStats'],
  getMegagroupStats: ['appStatisticsManager', 'getMegagroupStats'],
  getPublicForwards: ['appStatisticsManager', 'getMessagePublicForwards', undefined, publicForwards],
  getMessageStats: ['appStatisticsManager', 'getMessageStats'],
  getPollStats: ['appStatisticsManager', 'getPollStats'],
  getStoryStats: ['appStatisticsManager', 'getStoryStats'],
  loadAsyncGraph: ['appStatisticsManager', 'loadAsyncGraph', ({token, zoomX, internal}) => [token, zoomX, internal]]
});

export function createStatisticsService(context) {
  return createManagerService(statisticsBindings, context);
}
