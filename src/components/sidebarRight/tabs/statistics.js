import {SliderSuperTabEventable} from '@components/sliderTab';
import {i18n} from '@lib/langPack';
import formatNumber from '@helpers/number/formatNumber';
import themeController from '@helpers/themeController';

export const makeAbsStats = (current, approximate) => ({
  _: 'statsAbsValueAndPrev',
  current,
  previous: 0,
  approximate
});

export const createLoadableList = (props = {}) => {
  const state = {rendered: [], values: [], left: 0, count: 0, ...props};
  return [() => state, updater => {
    if(typeof updater === 'function')
      updater(state);
    return state;
  }];
};

export function MoreButton({count, callback, key = 'PollResults.LoadMore'}) {
  const button = document.createElement('button');
  button.className = 'btn btn-primary btn-transparent primary';
  button.textContent = i18n(key, [count]).textContent;
  button.onclick = callback;
  return button;
}

function appendValue(parent, title, value) {
  if(value === undefined || value === null)
    return;
  const row = document.createElement('div');
  row.className = 'statistics-overview-item';
  const name = document.createElement('span');
  name.className = 'statistics-overview-item-name';
  name.textContent = i18n(title).textContent;
  const result = document.createElement('strong');
  result.className = 'statistics-overview-item-value';
  const current = value.current ?? value;
  result.textContent = `${value.approximate ? '≈' : ''}${typeof current === 'number' ? formatNumber(current, 1) : current}`;
  row.append(name, result);
  parent.append(row);
}

function errorText(error) {
  return typeof error === 'string' ? error : error?.type || error?.message || 'Error.AnError';
}

export default class AppStatisticsTab extends SliderSuperTabEventable {
  async init(chatIdOrPeerId, mid, storyId, mode) {
    this.container.classList.add('statistics-container');
    const isPoll = mode === 'poll';
    const chatId = isPoll ? chatIdOrPeerId.toChatId() : chatIdOrPeerId;
    const peerId = isPoll ? chatIdOrPeerId : chatId.toPeerId(true);
    this.setTitle(isPoll ? 'PollStats.Title' : 'Statistics');
    const content = document.createElement('div');
    content.className = 'statistics-content';
    this.scrollable.append(content);
    const status = document.createElement('div');
    status.className = 'statistics-state';
    status.textContent = i18n('LoadingStats').textContent;
    content.append(status);
    try {
      const manager = this.managers.appStatisticsManager;
      const result = isPoll ? await manager.getPollStats({peerId, mid, dark: themeController.isNight()}) : await manager.getBroadcastStats({peerId, storyId, mid, dark: themeController.isNight()});
      const stats = result?.stats || result || {};
      status.remove();
      const overview = document.createElement('section');
      overview.className = 'statistics-overview section';
      appendValue(overview, isPoll ? 'PollStats.Votes' : 'StatisticViews', stats.views || stats.votes || stats.members);
      appendValue(overview, 'Reactions', stats.reactions);
      appendValue(overview, 'PublicShares', stats.public_shares);
      appendValue(overview, 'PrivateShares', stats.private_shares);
      appendValue(overview, 'MessagesChartTitle', stats.messages);
      content.append(overview);
      for(const [key, value] of Object.entries(stats)) {
        if(!value || !value._?.includes('statsGraph'))
          continue;
        const graph = document.createElement('section');
        graph.className = 'statistics-chart section';
        graph.dataset.graph = key;
        graph.textContent = i18n(`${key}ChartTitle` in stats ? `${key}ChartTitle` : 'Statistics').textContent;
        content.append(graph);
      }
    }
    catch(error) {
      status.className = 'statistics-state error';
      status.textContent = i18n(errorText(error)).textContent;
    }
  }
}
