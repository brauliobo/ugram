import {createManagerService} from '../transport';

export const statisticsBindings = Object.freeze({
  getBroadcastStats: ['appStatisticsManager', 'getBroadcastStats'],
  getMegagroupStats: ['appStatisticsManager', 'getMegagroupStats'],
  getMessageStats: ['appStatisticsManager', 'getMessageStats'],
  getPollStats: ['appStatisticsManager', 'getPollStats'],
  getStoryStats: ['appStatisticsManager', 'getStoryStats'],
  loadAsyncGraph: ['appStatisticsManager', 'loadAsyncGraph']
});

export function createStatisticsService(context) {
  return createManagerService(statisticsBindings, context);
}
