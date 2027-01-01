import {mountVueRegion, VueRegionMode} from '@/vue';
import StoryResults from '@components/stories/StoryResults.vue';
import {SliderSuperTabEventable} from '@components/sliderTab';
import I18n, {i18n, join} from '@lib/langPack';
import formatNumber from '@helpers/number/formatNumber';
import numberThousandSplitter from '@helpers/number/numberThousandSplitter';
import themeController from '@helpers/themeController';
import host, {HOST_EVENTS} from '@/host';
import appImManager from '@lib/appImManager';
import {openPeerProfile} from '@components/chat/userProfileRouting';
import {avatarNew} from '@components/avatarNew';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import {wrapReplyMedia} from '@components/chat/replyContainer';
import wrapMessageForReply from '@components/wrappers/messageForReply';
import {formatFullSentTime} from '@helpers/date';
import Icon from '@components/icon';
import Row from '@components/row';
import {createStoriesViewerWithPeer} from '@components/stories/viewer';
import {
  buildOverviewMetrics,
  buildThemeChartColors,
  createAsyncGraphQueue,
  createChartDateFormatters,
  formatPeriod,
  getOrderedGraphEntries,
  isEmptyGraphError,
  mountStatisticsChart
} from '@components/sidebarRight/tabs/statisticsCharts';
import backend from '@backend';
import {StatsKind} from '@backend/model';

const STATS_TIMEOUT_MS = 45000;
const INITIAL_EAGER_ASYNC_GRAPHS = 2;
const INITIAL_TOP_PEERS_LIMIT = 10;

export const makeAbsStats = (current, approximate) => backend.model.peer.createAbsStats(current, approximate);

export const createLoadableList = (props = {}) => {
  const state = {rendered: [], values: [], left: 0, count: 0, ...props};
  return [() => state, (updater) => {
    if(typeof updater === 'function') {
      updater(state);
    }
    return state;
  }];
};

export function MoreButton({count, callback, key = 'PollResults.LoadMore'}) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn btn-primary btn-transparent primary';
  button.textContent = i18n(key, [count]).textContent;
  button.onclick = callback;
  return button;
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
    const titleSpan = document.createElement('span');
    titleSpan.textContent = titleText;
    header.append(titleSpan);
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

function graphErrorText(graph) {
  return backend.model.peer.statsGraphDetails(graph).error || i18n('Error.AnError').textContent;
}

function requestErrorText(error) {
  return error.type || i18n('Error.AnError').textContent;
}

function appendOverviewMetric(parent, metric) {
  const row = document.createElement('div');
  row.className = 'statistics-overview-item';

  const result = document.createElement('strong');
  result.className = 'statistics-overview-item-value';
  result.textContent = metric.text;

  if(metric.delta) {
    const desc = document.createElement('span');
    desc.className = `statistics-overview-item-value-description ${metric.delta.isNegative ? 'red' : 'green'}`;
    desc.textContent = ` ${metric.delta.text}`;
    result.append(desc);
  } else if(metric.description) {
    const desc = document.createElement('span');
    desc.className = 'statistics-overview-item-value-description';
    desc.textContent = ` ${metric.description}`;
    result.append(desc);
  }

  const name = document.createElement('span');
  name.className = 'statistics-overview-item-name';
  name.textContent = i18n(metric.titleKey).textContent;

  row.append(result, name);
  parent.append(row);
}

function createChartPlaceholder() {
  const placeholder = document.createElement('div');
  placeholder.className = 'statistics-chart-placeholder';
  const label = document.createElement('span');
  label.className = 'sidebar-left-section-caption';
  label.textContent = i18n('LoadingStats').textContent;
  placeholder.append(label);
  return placeholder;
}

function createPostCountersFragment(details) {
  const fragment = document.createDocumentFragment();
  const pairs = [
    ['reactions', details.reactions],
    ['reply', details.forwards]
  ];
  for(const [iconName, count] of pairs) {
    if(!count) continue;
    const icon = Icon(iconName, 'statistics-post-counter-icon');
    if(iconName === 'reply') {
      icon.classList.add('icon-reflect');
    }
    const span = document.createElement('span');
    span.className = 'statistics-post-counter';
    span.append(icon, formatNumber(count, 1));
    fragment.append(span);
  }
  return fragment;
}

export default class AppStatisticsTab extends SliderSuperTabEventable {
  init(chatIdOrPeerId, mid, storyId, mode) {
    this.container.classList.add('statistics-container');
    const isPoll = mode === 'poll';
    const chatId = isPoll ? chatIdOrPeerId.toChatId() : chatIdOrPeerId;
    const peerId = isPoll ? chatIdOrPeerId : chatId.toPeerId(true);
    this.setTitle(isPoll ? 'PollStats.Title' : (storyId ? 'StoryStatistics' : (mid ? 'PostStatistics' : 'Statistics')));
    this._cleanupCallbacks = [];
    this.middlewareHelper.get().onDestroy(() => {
      this.cleanupRunResources();
    });
    const content = document.createElement('div');
    content.className = 'statistics-content';
    this.scrollable.append(content);
    void this.loadStats({chatId, peerId, mid, storyId, isPoll, content});
  }

  cleanupRunResources() {
    if(!this._cleanupCallbacks?.length) return;
    const callbacks = this._cleanupCallbacks.splice(0, this._cleanupCallbacks.length);
    for(const fn of callbacks) {
      try {
        fn();
      } catch{}
    }
  }

  async resolveRecentPostMessage(peerId, msgId) {
    try {
      const cached = await backend.messages.get({peerId, messageId: msgId});
      if(cached) return cached;
    } catch{}
    try {
      const loaded = await backend.messages.get({peerId, messageId: msgId, fresh: true});
      if(loaded) return loaded;
    } catch{}
    return null;
  }

  renderRecentPostsSection({peerId, items, middleware}) {
    if(!Array.isArray(items) || !items.length) return null;
    const section = createSection(i18n('RecentPosts').textContent);
    const list = document.createElement('div');
    list.className = 'statistics-posts-list';
    section.body.append(list);

    for(const item of items) {
      const itemKind = backend.model.peer.statsKind(item);
      if(itemKind !== StatsKind.INTERACTION_MESSAGE && itemKind !== StatsKind.INTERACTION_STORY) {
        continue;
      }
      const isStory = itemKind === StatsKind.INTERACTION_STORY;
      const itemDetails = backend.model.peer.statsInteractionDetails(item);
      const row = new Row({
        title: true,
        titleRight: i18n('Views', [numberThousandSplitter(itemDetails.views || 0)]),
        subtitle: true,
        subtitleRight: createPostCountersFragment(itemDetails),
        clickable: true,
        noWrap: true
      });
      row.container.classList.add('statistics-post', isStory ? 'statistics-post-story' : 'statistics-post-message');
      row.title.classList.add('statistics-post-title');

      const mediaEl = document.createElement('div');
      mediaEl.className = 'statistics-post-media';
      row.applyMediaElement(mediaEl, 'abitbigger');

      if(isStory) {
        row.title.textContent = i18n('Story').textContent;
        const avatar = avatarNew({middleware, peerId, size: 42});
        mediaEl.append(avatar.node);
        avatar.readyThumbPromise?.catch(() => undefined);
        row.container.onclick = () => {
          createStoriesViewerWithPeer({
            target: () => mediaEl,
            peerId,
            id: itemDetails.storyId
          });
        };
        void backend.stories.getByIds({peerId, storyIds: [itemDetails.storyId]}).then(([storyItem]) => {
          if(!middleware() || !storyItem?.date) return;
          row.subtitle.replaceChildren(formatFullSentTime(storyItem.date));
        }).catch(() => undefined);
      } else {
        const serverId = backend.model.message.serverId(itemDetails.msgId);
        row.title.textContent = `Post #${serverId}`;
        row.container.onclick = () => {
          appImManager.setInnerPeer({
            peerId,
            lastMsgId: itemDetails.msgId
          });
        };
        void this.populateRecentPostRow({peerId, msgId: itemDetails.msgId, row, mediaEl, middleware});
      }

      list.append(row.container);
    }

    return list.childElementCount ? section.container : null;
  }

  async populateRecentPostRow({peerId, msgId, row, mediaEl, middleware}) {
    const message = await this.resolveRecentPostMessage(peerId, msgId);
    if(!middleware()) return;

    let hasMediaThumb = false;
    if(message) {
      try {
        const mediaResult = await wrapReplyMedia({
          message,
          mediaEl,
          size: 42,
          middleware
        });
        hasMediaThumb = Boolean(mediaResult?.setMedia);
      } catch{}
      if(!middleware()) return;

      let summaryText = '';
      try {
        const summary = await wrapMessageForReply({
          message,
          plain: true,
          middleware
        });
        summaryText = typeof summary === 'string' ? summary.trim() : '';
      } catch{}
      if(!middleware()) return;

      if(!summaryText) {
        summaryText = backend.model.message.text(message).replace(/\s+/g, ' ').trim();
      }
      if(summaryText) {
        row.title.textContent = summaryText;
      }
      if(backend.model.message.date(message)) {
        row.subtitle.replaceChildren(formatFullSentTime(backend.model.message.date(message)));
      }
    }

    if(!hasMediaThumb) {
      const avatar = avatarNew({middleware, peerId, size: 42});
      mediaEl.replaceChildren(avatar.node);
      avatar.readyThumbPromise?.catch(() => undefined);
    }
  }

  createPeerRow(userPeerId, middleware) {
    const row = new Row({
      title: true,
      subtitle: true,
      clickable: true,
      noWrap: true
    });
    row.container.classList.add('statistics-top-row');

    const mediaEl = document.createElement('div');
    mediaEl.className = 'statistics-top-media';
    const avatar = avatarNew({peerId: userPeerId, size: 42, middleware});
    mediaEl.append(avatar.node);
    row.applyMediaElement(mediaEl, 'abitbigger');
    avatar.readyThumbPromise?.catch(() => undefined);

    if(userPeerId) {
      void wrapPeerTitle({peerId: userPeerId}).then((titleEl) => {
        if(!middleware()) return;
        row.title.replaceChildren(titleEl);
      }).catch(() => undefined);
      row.container.onclick = () => {
        openPeerProfile(userPeerId);
      };
    }

    return row;
  }

  renderPublicForwards(peerId, mid, middleware) {
    const section = createSection(I18n.format('PublicShares', true));
    const list = document.createElement('div');
    list.className = 'statistics-top-list';
    const more = MoreButton({key: 'Loading', callback: load});
    section.body.append(list, more);
    const createRow = (item) => {
      const row = this.createPeerRow(item.peerId, middleware);
      row.subtitle.replaceChildren(formatFullSentTime(item.date));
      row.container.onclick = () => item.storyId ?
        createStoriesViewerWithPeer({target: () => row.container, peerId: item.peerId, id: item.storyId}) :
        appImManager.setInnerPeer({peerId: item.peerId, lastMsgId: item.messageId});
      return row.container;
    };
    let offset = '';
    async function load() {
      more.disabled = true;
      more.replaceChildren(i18n('Loading'));
      try {
        const page = await backend.statistics.getPublicForwards({peerId, mid, offset, limit: 20});
        if(!middleware()) return;
        list.append(...page.items.map(createRow));
        offset = page.next;
        if(offset) more.replaceChildren(i18n('PollResults.LoadMore', [page.count - list.childElementCount]));
        else more.remove();
        if(!page.count) list.append(i18n('NoResult'));
      } catch(error) {
        more.replaceChildren(requestErrorText(error), ' · ', i18n('Retry'));
      } finally {
        more.disabled = false;
      }
    }
    void load();
    return section.container;
  }

  createTopPeerRow(item, middleware) {
    const itemDetails = backend.model.peer.statsTopMemberDetails(item);
    const row = this.createPeerRow(itemDetails.peerId, middleware);
    let parts;
    const itemKind = backend.model.peer.statsKind(item);
    if(itemKind === StatsKind.TOP_POSTER) {
      parts = [
        itemDetails.messages && i18n('messages', [itemDetails.messages]),
        itemDetails.avgChars && i18n('CharactersPerMessage', [i18n('Characters', [itemDetails.avgChars])])
      ];
    } else if(itemKind === StatsKind.TOP_ADMIN) {
      parts = [
        itemDetails.deleted && i18n('Deletions', [itemDetails.deleted]),
        itemDetails.banned && i18n('Bans', [itemDetails.banned]),
        itemDetails.kicked && i18n('Restrictions', [itemDetails.kicked])
      ];
    } else {
      parts = [
        itemDetails.invitations && i18n('Invitations', [itemDetails.invitations])
      ];
    }

    const filteredParts = parts.filter(Boolean);
    if(filteredParts.length) {
      row.subtitle.replaceChildren(...join(filteredParts, false));
    }

    return row.container;
  }

  renderTopPeersSections({overview, periodText, middleware}) {
    const groups = [
      ['TopMembers', overview.topPosters],
      ['TopAdmins', overview.topAdmins],
      ['TopInviters', overview.topInviters]
    ];
    const sections = [];
    for(const [titleKey, items] of groups) {
      if(!Array.isArray(items) || !items.length) continue;
      const section = createSection(i18n(titleKey).textContent, periodText);
      const list = document.createElement('div');
      list.className = 'statistics-top-list';
      section.body.append(list);

      const initialItems = items.slice(0, INITIAL_TOP_PEERS_LIMIT);
      const restItems = items.slice(INITIAL_TOP_PEERS_LIMIT);
      for(const item of initialItems) {
        list.append(this.createTopPeerRow(item, middleware));
      }

      if(restItems.length) {
        const moreBtn = MoreButton({
          count: restItems.length,
          callback: () => {
            moreBtn.remove();
            for(const item of restItems) {
              list.append(this.createTopPeerRow(item, middleware));
            }
          }
        });
        section.body.append(moreBtn);
      }
      sections.push(section.container);
    }
    return sections;
  }

  async loadStats({chatId, peerId, mid, storyId, isPoll, content}) {
    this.cleanupRunResources();
    const middleware = this.middlewareHelper.get();
    let loadingTimer;
    let loadingStatus;
    if(!content.childElementCount) {
      loadingTimer = setTimeout(() => {
        if(!middleware() || content.childElementCount) return;
        const loadingSection = createSection(i18n('StatisticOverview').textContent);
        loadingStatus = document.createElement('div');
        loadingStatus.className = 'sidebar-left-section-caption';
        loadingStatus.textContent = i18n('LoadingStats').textContent;
        loadingSection.body.append(loadingStatus);
        content.append(loadingSection.container);
      }, 150);
    }

    let timeoutId;
    try {
      const dark = themeController.isNight();
      let statsMode = isPoll ? 'poll' : (storyId ? 'story' : (mid ? 'message' : 'broadcast'));

      const fetchPromise = (async() => {
        if(isPoll) {
          return backend.statistics.getPollStats({peerId, mid, dark});
        }
        if(storyId) {
          return backend.statistics.getStoryStats({peerId, storyId, dark});
        }
        if(mid) {
          return backend.statistics.getMessageStats({peerId, mid, dark});
        }
        const isBroadcast = backend.model.peer.isBroadcastChannel(await backend.peers.get(chatId.toPeerId(true)));
        if(!middleware()) return;
        statsMode = isBroadcast ? 'broadcast' : 'megagroup';
        this.setTitle(isBroadcast ? 'Statistics' : 'GroupStats.Title');
        return isBroadcast ?
          backend.statistics.getBroadcastStats({peerId, dark}) :
          backend.statistics.getMegagroupStats({peerId, dark});
      })();

      const timeoutPromise = new Promise((_, reject) => {
        timeoutId = setTimeout(() => reject({type: 'STATS_TIMEOUT'}), STATS_TIMEOUT_MS);
      });
      const result = await Promise.race([fetchPromise, timeoutPromise]);
      clearTimeout(timeoutId);
      clearTimeout(loadingTimer);
      if(!middleware()) return;

      const {stats, dcId} = result;
      const statsKind = backend.model.peer.statsKind(stats);
      const nextContent = document.createDocumentFragment();

      const overview = backend.model.peer.statsOverviewDetails(stats);
      const periodText = formatPeriod(overview.period);
      const overviewMetrics = buildOverviewMetrics(overview, statsKind);
      if(overviewMetrics.length) {
        const overviewSection = createSection(i18n('StatisticOverview').textContent, periodText);
        const overviewElement = document.createElement('div');
        overviewElement.className = 'statistics-overview';
        for(const metric of overviewMetrics) {
          appendOverviewMetric(overviewElement, metric);
        }
        overviewSection.body.append(overviewElement);
        nextContent.append(overviewSection.container);
      }

      const mountedCharts = new Set();
      const formatters = createChartDateFormatters(I18n);
      let currentColors = buildThemeChartColors({isDark: themeController.isNight()});
      const allLabel = I18n.format('Chart.Tooltip.All', true);
      const zoomText = I18n.format('ZoomOut', true);

      const onThemeChanged = () => {
        const nextIsDark = themeController.isNight();
        currentColors = buildThemeChartColors({isDark: nextIsDark});
        for(const instance of mountedCharts) {
          instance.updateTheme(nextIsDark, currentColors);
        }
      };
      const unsubscribeTheme = host.events.on(HOST_EVENTS.THEME_CHANGED, onThemeChanged);
      this._cleanupCallbacks.push(() => {
        unsubscribeTheme();
        for(const instance of mountedCharts) {
          instance.destroy();
        }
        mountedCharts.clear();
      });

      const asyncQueue = createAsyncGraphQueue({concurrency: 2});
      this._cleanupCallbacks.push(() => asyncQueue.cancel());

      const pendingAsyncCards = new Map();
      let intersectionObserver = null;
      if(typeof IntersectionObserver !== 'undefined') {
        intersectionObserver = new IntersectionObserver((entries) => {
          for(const entry of entries) {
            if(!entry.isIntersecting) continue;
            const trigger = pendingAsyncCards.get(entry.target);
            if(trigger) {
              pendingAsyncCards.delete(entry.target);
              intersectionObserver.unobserve(entry.target);
              trigger(true);
            }
          }
        }, {
          root: this.scrollable.container,
          rootMargin: '250px 0px'
        });
        this._cleanupCallbacks.push(() => {
          intersectionObserver.disconnect();
          pendingAsyncCards.clear();
        });
      }

      const mountChartInto = async({chartHost, sectionContainer, statsGraph, titleText, percentage}) => {
        const mounted = await mountStatisticsChart({
          container: chartHost,
          statsGraph,
          title: titleText,
          percentage,
          dcId,
          loadAsyncGraph: (token, x, graphDcId) => backend.statistics.loadAsyncGraph({token, zoomX: x, internal: graphDcId}),
          isDark: themeController.isNight(),
          allLabel,
          zoomText,
          formatters,
          colors: currentColors
        });
        if(!middleware()) {
          mounted?.destroy();
          return;
        }
        if(!mounted) {
          if(isPoll) {
            chartHost.replaceChildren();
            const emptyMsg = document.createElement('div');
            emptyMsg.className = 'sidebar-left-section-caption';
            emptyMsg.textContent = i18n('PollStats.NoVotes').textContent;
            chartHost.append(emptyMsg);
          } else {
            sectionContainer.remove();
          }
          return;
        }
        mountedCharts.add(mounted);
      };

      const graphEntries = getOrderedGraphEntries(overview.graphs, statsMode);
      let asyncIndex = 0;

      for(const {key, graph, titleKey, percentage} of graphEntries) {
        const graphKind = backend.model.peer.statsKind(graph);
        if(graphKind === StatsKind.GRAPH_ERROR) {
          if(isPoll) {
            const titleText = i18n(titleKey).textContent;
            const graphSection = createSection(titleText);
            const detail = document.createElement('div');
            detail.className = 'sidebar-left-section-caption statistics-chart';
            detail.dataset.graph = key;
            detail.textContent = isEmptyGraphError(graph) ?
              i18n('PollStats.NoVotes').textContent :
              graphErrorText(graph);
            graphSection.body.append(detail);
            nextContent.append(graphSection.container);
          }
          continue;
        }

        const titleText = i18n(titleKey).textContent;
        const graphSection = createSection(titleText);
        const chartHost = document.createElement('div');
        chartHost.className = 'statistics-chart';
        chartHost.dataset.graph = key;
        graphSection.body.append(chartHost);
        nextContent.append(graphSection.container);

        if(graphKind === StatsKind.GRAPH) {
          chartHost.append(createChartPlaceholder());
          void mountChartInto({
            chartHost,
            sectionContainer: graphSection.container,
            statsGraph: graph,
            titleText,
            percentage
          }).catch(() => {
            if(!middleware()) return;
            graphSection.container.remove();
          });
        } else if(graphKind === StatsKind.GRAPH_ASYNC) {
          const graphDetails = backend.model.peer.statsGraphDetails(graph);
          chartHost.append(createChartPlaceholder());
          const loadThisAsyncGraph = (priority = false) => {
            if(!chartHost.firstElementChild || chartHost.querySelector('.statistics-chart-error')) {
              chartHost.replaceChildren(createChartPlaceholder());
            }
            void asyncQueue.enqueue(async() => {
              if(!middleware()) return;
              const resolved = await backend.statistics.loadAsyncGraph({token: graphDetails.token, internal: dcId});
              if(!middleware()) return;
              const isResolvedError = backend.model.peer.statsKind(resolved) === StatsKind.GRAPH_ERROR;
              if(!resolved || isResolvedError) {
                if(isPoll) {
                  chartHost.replaceChildren();
                  const msg = document.createElement('div');
                  msg.className = 'sidebar-left-section-caption';
                  msg.textContent = isEmptyGraphError(resolved) ?
                    i18n('PollStats.NoVotes').textContent :
                    graphErrorText(resolved);
                  chartHost.append(msg);
                } else if(isEmptyGraphError(resolved) || isResolvedError) {
                  graphSection.container.remove();
                }
                return;
              }
              await mountChartInto({
                chartHost,
                sectionContainer: graphSection.container,
                statsGraph: resolved,
                titleText,
                percentage
              });
            }, {priority}).catch((err) => {
              if(!middleware()) return;
              chartHost.replaceChildren();
              const errBox = document.createElement('div');
              errBox.className = 'statistics-chart-error';
              const msg = document.createElement('div');
              msg.className = 'sidebar-left-section-caption';
              msg.textContent = requestErrorText(err);
              const retryBtn = document.createElement('button');
              retryBtn.type = 'button';
              retryBtn.className = 'btn-primary btn-transparent primary statistics-chart-retry';
              retryBtn.textContent = i18n('Retry').textContent;
              retryBtn.onclick = () => loadThisAsyncGraph(true);
              errBox.append(msg, retryBtn);
              chartHost.append(errBox);
            });
          };

          const shouldEagerLoad = asyncIndex < INITIAL_EAGER_ASYNC_GRAPHS || !intersectionObserver;
          asyncIndex++;
          if(shouldEagerLoad) {
            loadThisAsyncGraph(true);
          } else {
            pendingAsyncCards.set(graphSection.container, loadThisAsyncGraph);
            intersectionObserver.observe(graphSection.container);
          }
        }
      }

      if(storyId) {
        const forwards = createSection(i18n('Story.PublicForwards').textContent);
        const host = document.createElement('div');
        forwards.body.append(host);
        const list = mountVueRegion({
          component: StoryResults,
          target: host,
          mode: VueRegionMode.PURE_VAPOR,
          props: {
            load: offset => backend.statistics.getStoryForwards({peerId, storyId, offset}),
            open({peerId, story, messageId}) {
              if(story) return createStoriesViewerWithPeer({peerId, id: story.id, singleStory: true});
              return appImManager.setInnerPeer({peerId, lastMsgId: messageId});
            }
          }
        });
        this._cleanupCallbacks.push(() => list.unmount());
        nextContent.append(forwards.container);
      }

      if(statsMode === 'message' && backend.supports('statistics')) {
        nextContent.append(this.renderPublicForwards(peerId, mid, middleware));
      }

      const recentPostsSection = this.renderRecentPostsSection({
        peerId,
        items: overview.recentPostsInteractions,
        middleware
      });
      if(recentPostsSection) {
        nextContent.append(recentPostsSection);
      }

      const topPeersSections = this.renderTopPeersSections({
        overview,
        periodText,
        middleware
      });
      for(const sectionEl of topPeersSections) {
        nextContent.append(sectionEl);
      }

      if(!nextContent.childElementCount) {
        const emptySection = createSection(i18n('Statistics').textContent);
        const empty = document.createElement('div');
        empty.className = 'sidebar-left-section-caption';
        empty.textContent = i18n(isPoll ? 'PollStats.NoVotes' : 'NoResult').textContent;
        emptySection.body.append(empty);
        nextContent.append(emptySection.container);
      }
      content.replaceChildren(nextContent);
    } catch(error) {
      clearTimeout(timeoutId);
      clearTimeout(loadingTimer);
      if(!middleware()) return;
      const errorSection = createSection(i18n('StatisticOverview').textContent);
      const errStatus = document.createElement('div');
      errStatus.className = 'sidebar-left-section-caption';
      errStatus.textContent = requestErrorText(error);
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'btn-primary btn-transparent primary';
      retryBtn.textContent = i18n('Retry').textContent;
      retryBtn.onclick = () => {
        void this.loadStats({chatId, peerId, mid, storyId, isPoll, content});
      };
      errorSection.body.append(errStatus, retryBtn);
      content.replaceChildren(errorSection.container);
    }
  }
}
