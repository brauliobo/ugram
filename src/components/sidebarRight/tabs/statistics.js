import {SliderSuperTabEventable} from '@components/sliderTab';
import {i18n} from '@lib/langPack';
import formatNumber from '@helpers/number/formatNumber';
import themeController from '@helpers/themeController';

const STATS_TIMEOUT_MS = 12000;

const GRAPH_TITLE_KEYS = {
  growth_graph: 'GrowthChartTitle',
  followers_graph: 'FollowersChartTitle',
  mute_graph: 'NotificationsMuted',
  top_hours_graph: 'TopHoursChartTitle',
  interactions_graph: 'InteractionsChartTitle',
  iv_interactions_graph: 'IVInteractionsChartTitle',
  views_by_source_graph: 'ViewsBySourceChartTitle',
  new_followers_by_source_graph: 'NewFollowersBySourceChartTitle',
  languages_graph: 'LanguagesChartTitle',
  reactions_by_emotion_graph: 'ReactionsByEmotionChartTitle',
  story_interactions_graph: 'StoryInteractionsChartTitle',
  story_reactions_by_emotion_graph: 'StoryReactionsByEmotionChartTitle',
  members_graph: 'GroupMembersChartTitle',
  new_members_by_source_graph: 'NewMembersBySourceChartTitle',
  messages_graph: 'MessagesChartTitle',
  actions_graph: 'ActionsChartTitle',
  weekdays_graph: 'TopDaysOfWeekChartTitle',
  views_graph: 'StatisticViews',
  votes_graph: 'PollStats.Votes'
};

export const makeAbsStats = (current, approximate) => ({
  _: 'statsAbsValueAndPrev',
  current,
  previous: 0,
  approximate
});

export const createLoadableList = (props = {}) => {
  const state = {rendered: [], values: [], left: 0, count: 0, ...props};
  return [() => state, (updater) => {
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

function formatStatDelta(value) {
  if(!value || value._ !== 'statsAbsValueAndPrev') return '';
  const diff = (value.current || 0) - (value.previous || 0);
  if(!diff) return '';
  const sign = diff > 0 ? '+' : '';
  const pct = value.previous ? ` (${sign}${Math.round((diff / value.previous) * 1000) / 10}%)` : '';
  return `${sign}${formatNumber(diff, 1)}${pct}`;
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

function appendValue(parent, titleKey, value) {
  const text = formatStatValue(value);
  if(text === undefined) return;
  const row = document.createElement('div');
  row.className = 'statistics-overview-item';
  const result = document.createElement('strong');
  result.className = 'statistics-overview-item-value';
  result.textContent = text;
  const delta = formatStatDelta(value);
  if(delta) {
    const desc = document.createElement('span');
    desc.className = `statistics-overview-item-value-description ${delta.startsWith('-') ? 'red' : 'green'}`;
    desc.textContent = ` ${delta}`;
    result.append(desc);
  }
  const name = document.createElement('span');
  name.className = 'statistics-overview-item-name';
  name.textContent = i18n(titleKey).textContent;
  row.append(result, name);
  parent.append(row);
}

function formatPeriod(period) {
  if(!period?.min_date || !period?.max_date) return '';
  const fmt = new Intl.DateTimeFormat(undefined, {day: 'numeric', month: 'short', year: 'numeric'});
  return `${fmt.format(new Date(period.min_date * 1000))} – ${fmt.format(new Date(period.max_date * 1000))}`;
}

function createSection(titleText, rightText) {
  const container = document.createElement('div');
  container.className = 'sidebar-left-section-container';
  const section = document.createElement('div');
  section.className = 'sidebar-left-section';
  const body = document.createElement('div');
  body.className = 'sidebar-left-section-content';
  if(titleText) {
    const header = document.createElement('div');
    header.className = 'sidebar-left-section-name';
    header.textContent = titleText;
    if(rightText) {
      const right = document.createElement('span');
      right.className = 'sidebar-left-section-name-right';
      right.textContent = rightText;
      header.append(right);
    }
    body.append(header);
  }
  section.append(body);
  container.append(section);
  return {container, body};
}

function errorText(error) {
  const raw = typeof error === 'string' ? error : error?.type || error?.message || '';
  if(!raw) return i18n('Error.AnError').textContent;
  return raw;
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
    void this.loadStats({chatId, peerId, mid, storyId, isPoll, content});
  }

  async loadStats({chatId, peerId, mid, storyId, isPoll, content}) {
    const middleware = this.middlewareHelper.get();
    content.replaceChildren();
    const loadingSection = createSection(i18n('StatisticOverview').textContent);
    const status = document.createElement('div');
    status.className = 'sidebar-left-section-caption';
    status.textContent = i18n('LoadingStats').textContent;
    loadingSection.body.append(status);
    content.append(loadingSection.container);

    try {
      const manager = this.managers.appStatisticsManager;
      const dark = themeController.isNight();
      const fetchPromise = (async() => {
        if(isPoll) {
          return manager.getPollStats({peerId, mid, dark});
        }
        const isBroadcast = await this.managers.appChatsManager.isBroadcast(chatId);
        if(!middleware()) return;
        return isBroadcast ?
          manager.getBroadcastStats({peerId, storyId, mid, dark}) :
          manager.getMegagroupStats({peerId, dark});
      })();
      const result = await Promise.race([
        fetchPromise,
        new Promise((_, reject) => setTimeout(() => reject(new Error('STATS_TIMEOUT')), STATS_TIMEOUT_MS))
      ]);
      if(!middleware()) return;
      const stats = result?.stats || result || {};
      content.replaceChildren();

      const overviewSection = createSection(i18n('StatisticOverview').textContent, formatPeriod(stats.period));
      const overview = document.createElement('div');
      overview.className = 'statistics-overview';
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
        overviewSection.body.append(overview);
        content.append(overviewSection.container);
      }

      for(const [key, value] of Object.entries(stats)) {
        if(!value || !value._?.includes('statsGraph')) continue;
        const titleKey = GRAPH_TITLE_KEYS[key] || 'Statistics';
        const graphSection = createSection(i18n(titleKey).textContent);
        const detail = document.createElement('div');
        detail.className = 'sidebar-left-section-caption statistics-chart';
        detail.dataset.graph = key;
        if(value._ === 'statsGraphError') {
          detail.textContent = value.error || i18n('NoResult').textContent;
        } else if(value._ === 'statsGraphAsync') {
          detail.textContent = i18n('LoadingStats').textContent;
        } else {
          detail.textContent = i18n('StatisticOverview').textContent;
        }
        graphSection.body.append(detail);
        content.append(graphSection.container);
      }

      if(!content.childElementCount) {
        const emptySection = createSection(i18n('Statistics').textContent);
        const empty = document.createElement('div');
        empty.className = 'sidebar-left-section-caption';
        empty.textContent = i18n('NoResult').textContent;
        emptySection.body.append(empty);
        content.append(emptySection.container);
      }
    } catch(error) {
      if(!middleware()) return;
      status.textContent = errorText(error);
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'btn-primary btn-transparent primary';
      retryBtn.textContent = i18n('Retry').textContent;
      retryBtn.onclick = () => {
        void this.loadStats({chatId, peerId, mid, storyId, isPoll, content});
      };
      loadingSection.body.append(retryBtn);
    }
  }
}
