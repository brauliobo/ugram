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

function formatStatValue(value) {
  if(value === undefined || value === null) return undefined;
  if(value._ === 'statsPercentValue') {
    const pct = value.total ? Math.round((value.part / value.total) * 1000) / 10 : 0;
    return `${pct}%`;
  }
  const current = value.current ?? value;
  const formatted = typeof current === 'number' ? formatNumber(current, 1) : String(current);
  return `${value.approximate ? '≈' : ''}${formatted}`;
}

function appendValue(parent, title, value) {
  const text = formatStatValue(value);
  if(text === undefined) return;
  const row = document.createElement('div');
  row.className = 'statistics-overview-item';
  const name = document.createElement('span');
  name.className = 'statistics-overview-item-name';
  name.textContent = i18n(title).textContent;
  const result = document.createElement('strong');
  result.className = 'statistics-overview-item-value';
  result.textContent = text;
  row.append(name, result);
  parent.append(row);
}

function errorText(error) {
  return typeof error === 'string' ? error : error?.type || error?.message || 'Error.AnError';
}

export default class AppStatisticsTab extends SliderSuperTabEventable {
  init(chatIdOrPeerId, mid, storyId, mode) {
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
    // Load asynchronously so SliderSuperTab.open() activates the tab immediately
    // instead of leaving it invisible while waiting on the stats DC RPC.
    void this.loadStats({chatId, peerId, mid, storyId, isPoll, content, status});
  }

  async loadStats({chatId, peerId, mid, storyId, isPoll, content, status}) {
    const middleware = this.middlewareHelper.get();
    try {
      const manager = this.managers.appStatisticsManager;
      const dark = themeController.isNight();
      let result;
      if(isPoll) {
        result = await manager.getPollStats({peerId, mid, dark});
      } else {
        const isBroadcast = await this.managers.appChatsManager.isBroadcast(chatId);
        if(!middleware()) return;
        result = isBroadcast ?
          await manager.getBroadcastStats({peerId, storyId, mid, dark}) :
          await manager.getMegagroupStats({peerId, dark});
      }
      if(!middleware()) return;
      const stats = result?.stats || result || {};
      status.remove();
      const overview = document.createElement('section');
      overview.className = 'statistics-overview section';
      if(isPoll) {
        appendValue(overview, 'PollStats.Votes', stats.votes || stats.views);
      } else {
        appendValue(overview, stats.followers ? 'FollowersChartTitle' : 'MembersOverviewTitle', stats.followers || stats.members);
        appendValue(overview, 'ViewsPerPost', stats.views_per_post || stats.views);
        appendValue(overview, 'SharesPerPost', stats.shares_per_post || stats.public_shares);
        appendValue(overview, 'ReactionsPerPost', stats.reactions_per_post || stats.reactions);
        appendValue(overview, 'EnabledNotifications', stats.enabled_notifications);
        appendValue(overview, 'ViewsPerStory', stats.views_per_story);
        appendValue(overview, 'SharesPerStory', stats.shares_per_story);
        appendValue(overview, 'ReactionsPerStory', stats.reactions_per_story);
        appendValue(overview, 'MessagesOverview', stats.messages);
        appendValue(overview, 'ViewingMembers', stats.viewers);
        appendValue(overview, 'PostingMembers', stats.posters);
      }
      if(overview.childElementCount) {
        content.append(overview);
      }
      for(const [key, value] of Object.entries(stats)) {
        if(!value || !value._?.includes('statsGraph'))
          continue;
        const graph = document.createElement('section');
        graph.className = 'statistics-chart section';
        graph.dataset.graph = key;
        graph.textContent = i18n(`${key}ChartTitle` in stats ? `${key}ChartTitle` : 'Statistics').textContent;
        content.append(graph);
      }
      if(!content.childElementCount) {
        status.textContent = i18n('NoResult').textContent;
        content.append(status);
      }
    } catch(error) {
      if(!middleware()) return;
      status.className = 'statistics-state error';
      status.textContent = i18n(errorText(error)).textContent;
    }
  }
}
