var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import I18n, { i18n, join, joinElementsWith } from '@lib/langPack';
import Section from '@components/section';
import { SliderSuperTabEventable } from '@components/sliderTab';
import { For, render } from 'solid-js/web';
import { Show, createEffect, createRoot, createSignal, onMount } from 'solid-js';
import formatNumber from '@helpers/number/formatNumber';
import { FontFamily } from '@config/font';
import rootScope from '@lib/rootScope';
import customProperties from '@helpers/dom/customProperties';
import { hexToRgb, mixColors } from '@helpers/color';
import emptyPlaceholder from '@components/emptyPlaceholder';
import deferredPromise from '@helpers/cancellablePromise';
import liteMode from '@helpers/liteMode';
import classNames from '@helpers/string/classNames';
import Icon from '@components/icon';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import Row from '@components/row';
import { wrapReplyDivAndCaption } from '@components/chat/replyContainer';
import { formatFullSentTime } from '@helpers/date';
import numberThousandSplitter from '@helpers/number/numberThousandSplitter';
import { wrapStoryMedia } from '@components/stories/preview';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import findUpClassName from '@helpers/dom/findUpClassName';
import appDialogsManager from '@lib/appDialogsManager';
import Button from '@components/buttonTsx';
import themeController from '@helpers/themeController';
import assumeType from '@helpers/assumeType';
import getChatMembersString from '@components/wrappers/getChatMembersString';
import createContextMenu from '@helpers/dom/createContextMenu';
import appImManager from '@lib/appImManager';
import { createStoriesViewerWithPeer } from '@components/stories/viewer';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import { avatarNew } from '@components/avatarNew';
import wrapPeerTitle from '@components/wrappers/peerTitle';
const CHANNEL_GRAPHS_TITLES = {
    growth_graph: 'GrowthChartTitle',
    followers_graph: 'FollowersChartTitle',
    mute_graph: 'Notifications',
    top_hours_graph: 'TopHoursChartTitle',
    views_by_source_graph: 'ViewsBySourceChartTitle',
    new_followers_by_source_graph: 'NewFollowersBySourceChartTitle',
    languages_graph: 'LanguagesChartTitle',
    interactions_graph: 'InteractionsChartTitle',
    iv_interactions_graph: 'IVInteractionsChartTitle',
    reactions_by_emotion_graph: 'ReactionsByEmotionChartTitle',
    story_interactions_graph: 'StoryInteractionsChartTitle',
    story_reactions_by_emotion_graph: 'StoryReactionsByEmotionChartTitle'
};
const GROUP_GRAPH_TITLES = {
    growth_graph: 'GrowthChartTitle',
    members_graph: 'GroupMembersChartTitle',
    new_members_by_source_graph: 'NewMembersBySourceChartTitle',
    languages_graph: 'MembersLanguageChartTitle',
    messages_graph: 'MessagesChartTitle',
    actions_graph: 'ActionsChartTitle',
    top_hours_graph: 'TopHoursChartTitle',
    weekdays_graph: 'TopDaysOfWeekChartTitle'
};
const MESSAGE_GRAPH_TITLES = {
    views_graph: 'ViewsAndSharesChartTitle',
    reactions_by_emotion_graph: 'ReactionsByEmotionChartTitle',
    votes_graph: 'PollStats.Votes'
};
const STORY_GRAPH_TITLES = {
    views_graph: 'ViewsAndSharesChartTitle',
    reactions_by_emotion_graph: 'ReactionsByEmotionChartTitle'
};
const POLL_GRAPH_TITLES = {
    votes_graph: 'PollStats.Votes'
};
const getStatisticsErrorText = (error) => {
    if (typeof (error) === 'string')
        return error;
    if (!error || typeof (error) !== 'object')
        return;
    const apiErrorType = error.type;
    if (apiErrorType)
        return apiErrorType;
    const message = error.message;
    if (typeof (message) === 'string')
        return message;
};
const CHANNEL_OVERVIEW_ITEMS = {
    followers: 'FollowersChartTitle',
    enabled_notifications: 'EnabledNotifications',
    views_per_post: 'ViewsPerPost',
    views_per_story: 'ViewsPerStory',
    shares_per_post: 'SharesPerPost',
    shares_per_story: 'SharesPerStory',
    reactions_per_post: 'ReactionsPerPost',
    reactions_per_story: 'ReactionsPerStory'
};
const GROUP_OVERVIEW_ITEMS = {
    members: 'MembersOverviewTitle',
    messages: 'MessagesOverview',
    viewers: 'ViewingMembers',
    posters: 'PostingMembers'
};
const MESSAGE_OVERVIEW_ITEMS = {
    views: 'StatisticViews',
    public_shares: 'PublicShares',
    reactions: 'Reactions',
    private_shares: 'PrivateShares'
};
const STORY_OVERVIEW_ITEMS = MESSAGE_OVERVIEW_ITEMS;
let TChartPromise;
let _TChart;
function ensureTChart() {
    return TChartPromise !== null && TChartPromise !== void 0 ? TChartPromise : (TChartPromise = import('../../../lib/tchart/chart').then((module) => {
        _TChart = module.default;
    }));
}
function extractColor(color) {
    return color.substring(color.indexOf('#'));
}
export const makeAbsStats = (value, approximate) => {
    return {
        _: 'statsAbsValueAndPrev',
        current: value,
        previous: 0,
        approximate
    };
};
export const createLoadableList = (props = {}) => {
    return createSignal(Object.assign({ rendered: [], values: [], left: 0, count: 0 }, props), { equals: false });
};
export const MoreButton = (props) => {
    return (<Button text={props.key || 'PollResults.LoadMore'} textArgs={[props.count]} onClick={(e) => props.callback(e)} class="btn btn-primary btn-transparent primary" icon="down"/>);
};
const StatisticsOverviewItem = ({ value, title, includeZeroValue, describePercentage }) => {
    const isPercentage = value._ === 'statsPercentValue';
    let v;
    if (isPercentage) {
        const n = (value.part / value.total * 100).toFixed(2);
        v = `${n}%`;
        if (describePercentage) {
            v = (<>
          {`≈${value.part} `}
          <span class="statistics-overview-item-value-description">
            {v}
          </span>
        </>);
        }
    }
    else {
        v = formatNumber(value.current, 1);
        if (value.approximate) {
            v = '≈' + v;
        }
        if (!value.current && !value.previous && !includeZeroValue) {
            return;
        }
        if (value.current !== value.previous && value.previous) {
            const diff = value.current - value.previous;
            const absDiff = Math.abs(diff);
            const vv = `${diff > 0 ? '+' : '-'}${formatNumber(absDiff, 1)}`;
            const p = +(Math.abs(1 - value.current / value.previous) * 100).toFixed(2);
            const str = `${vv} (${p}%)`;
            v = (<>
          {v}{' '}
          <span class={classNames('statistics-overview-item-value-description', diff > 0 ? 'green' : 'red')}>
            {str}
          </span>
        </>);
        }
    }
    return (<div class="statistics-overview-item">
      <div class="statistics-overview-item-value">
        {v}
      </div>
      <div class="statistics-overview-item-name">
        {i18n(title)}
      </div>
    </div>);
};
export const StatisticsOverviewItems = (props) => {
    return (<div class="statistics-overview">
      <For each={props.items}>{StatisticsOverviewItem}</For>
    </div>);
};
export default class AppStatisticsTab extends SliderSuperTabEventable {
    constructor() {
        super(...arguments);
        this.renderPeer = (peer) => __awaiter(this, void 0, void 0, function* () {
            const peerId = peer._ === 'message' ? peer.peerId : peer.user_id.toPeerId(false);
            const loadPromises = [];
            const { dom } = appDialogsManager.addDialogNew({
                peerId: peerId,
                container: false,
                rippleEnabled: true,
                avatarSize: 'abitbigger',
                loadPromises,
                wrapOptions: {
                    middleware: this.middlewareHelper.get()
                },
                meAsSaved: false
            });
            let toJoin;
            if (peer._ === 'message') {
                toJoin = [
                    yield getChatMembersString(peerId.toChatId()),
                    i18n('Views', [formatNumber(peer.views, 1)])
                ];
                dom.listEl.dataset.mid = '' + peer.mid;
            }
            else if (peer._ === 'statsGroupTopPoster') {
                toJoin = [
                    peer.messages && i18n('messages', [peer.messages]),
                    peer.avg_chars && i18n('CharactersPerMessage', [i18n('Characters', [peer.avg_chars])])
                ];
            }
            else if (peer._ === 'statsGroupTopAdmin') {
                toJoin = [
                    peer.deleted && i18n('Deletions', [peer.deleted]),
                    peer.banned && i18n('Bans', [peer.banned]),
                    peer.kicked && i18n('Restrictions', [peer.kicked])
                ];
            }
            else {
                toJoin = [
                    peer.invitations && i18n('Invitations', [peer.invitations])
                ];
            }
            toJoin = toJoin.filter(Boolean);
            if (toJoin.length) {
                dom.lastMessageSpan.replaceChildren(...join(toJoin, false));
            }
            yield Promise.all(loadPromises);
            return { container: dom.listEl, peerId };
        });
        this.renderPublicForward = (publicForward) => __awaiter(this, void 0, void 0, function* () {
            if (publicForward._ === 'publicForwardMessage') {
                const message = publicForward.message;
                return this.renderRecentPost({
                    _: 'postInteractionCountersMessage',
                    forwards: message.forwards,
                    msg_id: message.mid,
                    views: message.views,
                    reactions: message.reactions ? message.reactions.results.reduce((acc, v) => acc + v.count, 0) : 0
                }, message.peerId, message);
            }
            const storyItem = publicForward.story;
            if (!storyItem) {
                return;
            }
            const storyViews = storyItem.views;
            return this.renderRecentPost({
                _: 'postInteractionCountersStory',
                forwards: (storyViews === null || storyViews === void 0 ? void 0 : storyViews.forwards_count) || 0,
                story_id: storyItem.id,
                views: (storyViews === null || storyViews === void 0 ? void 0 : storyViews.views_count) || 0,
                reactions: (storyViews === null || storyViews === void 0 ? void 0 : storyViews.reactions_count) || 0
            }, getPeerId(publicForward.peer), undefined, storyItem);
        });
    }
    onOpenAfterTimeout() {
        this.openPromise.resolve();
    }
    _construct(recentPosts, topPosters, topAdmins, topInviters, publicForwards, currentPost) {
        const dateElement = new I18n.IntlDateElement({ options: {} });
        const getLabelDate = (value, options = {}) => {
            var _a, _b;
            (_a = options.displayYear) !== null && _a !== void 0 ? _a : (options.displayYear = true);
            (_b = options.isMonthShort) !== null && _b !== void 0 ? _b : (options.isMonthShort = true);
            const date = new Date(value);
            dateElement.update({
                date,
                options: {
                    weekday: options.displayWeekDay ? options.isShort ? 'short' : 'long' : undefined,
                    year: options.displayYear ? 'numeric' : undefined,
                    hour: options.displayHours ? '2-digit' : undefined,
                    minute: options.displayHours ? '2-digit' : undefined,
                    month: options.isMonthShort ? 'short' : 'long',
                    day: 'numeric'
                }
            });
            return dateElement.element.textContent;
        };
        const getLabelTime = (value) => {
            const date = new Date(value);
            dateElement.update({
                date,
                options: {
                    hour: '2-digit',
                    minute: '2-digit'
                }
            });
            return dateElement.element.textContent;
        };
        const makeColors = () => {
            const surface = customProperties.getProperty('surface-color');
            const primary = customProperties.getProperty('primary-color');
            const secondary = customProperties.getProperty('secondary-color');
            const surfaceRgb = hexToRgb(surface);
            const miniMask = mixColors(hexToRgb(secondary), mixColors(hexToRgb(primary), surfaceRgb, 0.1), 0.2);
            const miniFrame = mixColors(hexToRgb(secondary), mixColors(hexToRgb(primary), surfaceRgb, 0.3), 0.4);
            const colors = {
                primary: customProperties.getProperty('primary-color'),
                secondary: customProperties.getProperty('secondary-color'),
                background: surface,
                backgroundRgb: surfaceRgb,
                text: customProperties.getProperty('primary-text-color'),
                dates: customProperties.getProperty('secondary-text-color'),
                grid: `rgba(${hexToRgb(customProperties.getProperty('secondary-text-color')).join(', ')}, 0.2)`,
                axis: {
                    x: customProperties.getProperty('secondary-text-color'),
                    y: customProperties.getProperty('secondary-text-color')
                },
                barsSelectionBackground: `rgba(${surfaceRgb.join(', ')}, 0.5)`,
                miniMask: `rgba(${miniMask.join(', ')}, 0.6)`,
                miniFrame: `rgb(${miniFrame.join(', ')})`
            };
            return colors;
        };
        let colors = makeColors();
        this.listenerSetter.add(rootScope)('theme_changed', () => {
            colors = makeColors();
        });
        const titles = this.isPoll ? POLL_GRAPH_TITLES : (this.isBroadcast ? CHANNEL_GRAPHS_TITLES : (this.isMegagroup ? GROUP_GRAPH_TITLES : (this.isStory ? STORY_GRAPH_TITLES : MESSAGE_GRAPH_TITLES)));
        const graphs = Object.keys(titles).map((key) => {
            var _a;
            const statsGraph = this.stats[key];
            return statsGraph && {
                statsGraph,
                title: titles[key],
                percentage: key === 'languages_graph',
                dcId: (_a = this.graphDcIds.get(key)) !== null && _a !== void 0 ? _a : this.dcId
            };
        }).filter(Boolean);
        const renderGraph = ({ statsGraph, title, percentage, dcId }) => {
            onMount(() => {
                let data = JSON.parse(statsGraph.json.data);
                // console.log('data', JSON.parse(statsGraph.json.data));
                const prepareData = (data, percentage) => {
                    for (const i in data.colors) {
                        const color = data.colors[i];
                        data.colors[i] = extractColor(color);
                    }
                    if (percentage)
                        for (const i in data.types) {
                            if (data.types[i] === 'bar') {
                                data.types[i] = 'area';
                            }
                        }
                    return data;
                };
                data = prepareData(data, percentage);
                const addOptions = {
                    getLabelDate,
                    getLabelTime,
                    tooltipOnHover: true
                };
                const zoomToken = statsGraph.zoom_token;
                const tChart = _TChart.render({
                    container,
                    data: Object.assign(Object.assign(Object.assign({}, data), addOptions), { x_on_zoom: zoomToken ? (x) => __awaiter(this, void 0, void 0, function* () {
                            const statsGraph = yield this.managers.appStatisticsManager.loadAsyncGraph(zoomToken, x, dcId);
                            if (statsGraph._ === 'statsGraphError') {
                                return;
                            }
                            // console.log('zoom data', JSON.parse((statsGraph as StatsGraph.statsGraph).json.data));
                            return Object.assign(Object.assign({}, prepareData(JSON.parse(statsGraph.json.data), percentage)), addOptions);
                        }) : undefined }),
                    settings: {
                        darkMode: themeController.isNight(),
                        ALL_LABEL: I18n.format('Chart.Tooltip.All', true),
                        DATES_SIDE: 'left',
                        DATES_WEIGHT: 'normal',
                        DATES_FONT_SIZE: 14,
                        ZOOM_TEXT: I18n.format('ZoomOut', true),
                        FONT: {
                            family: FontFamily,
                            bold: '500',
                            normal: '400'
                        },
                        COLORS: colors
                    }
                });
                const setStyles = () => {
                    const p = [
                        ['primary-color', colors.primary],
                        ['background-color', colors.background],
                        ['background-color-rgb', colors.backgroundRgb.join(', ')],
                        ['text-color', colors.text],
                        ['secondary-color', colors.secondary],
                        ['font-family', FontFamily]
                    ];
                    p.forEach(([property, value]) => {
                        tChart.$wrapper.style.setProperty(`--tchart-${property}`, value);
                    });
                };
                setStyles();
                this.listenerSetter.add(rootScope)('theme_changed', () => {
                    tChart.setDarkMode(themeController.isNight(), Object.assign({}, colors));
                    setStyles();
                });
            });
            const titleElement = document.createElement('div');
            const captionElement = document.createElement('div');
            titleElement.classList.add('statistics-title');
            const t = i18n(title);
            t.classList.add('statistics-title-text');
            titleElement.append(t);
            // let zoomOutElement: HTMLElement;
            // if(graph.zoomToken || graph.isPercentage) {
            //   zoomOutElement = document.createElement('div');
            //   zoomOutElement.classList.add('statistics-title-zoom');
            //   zoomOutElement.append(Icon('zoomout', 'statistics-title-zoom-icon'), i18n('ZoomOut'));
            //   titleElement.append(zoomOutElement);
            // }
            let container;
            return (<Section name={titleElement} nameRight={captionElement}>
          <div class="statistics-chart" ref={container}></div>
        </Section>);
        };
        const overviewTitles = this.isPoll ? undefined : (this.stats._ === 'stats.broadcastStats' ? CHANNEL_OVERVIEW_ITEMS : (this.isMegagroup ? GROUP_OVERVIEW_ITEMS : (this.isStory ? STORY_OVERVIEW_ITEMS : MESSAGE_OVERVIEW_ITEMS)));
        const overviewItems = Object.keys(overviewTitles || {}).map((key) => {
            const value = this.stats[key];
            return value && {
                value,
                title: overviewTitles[key]
            };
        }).filter(Boolean);
        const formatDateRange = (min, max) => {
            return joinElementsWith([min, max].map((timestamp) => {
                return new I18n.IntlDateElement({
                    date: new Date(timestamp * 1e3),
                    options: {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric'
                    }
                }).element;
            }), ' — ');
        };
        const period = this.stats.period;
        const topPeersTitles = ['TopMembers', 'TopAdmins', 'TopInviters'];
        let postsContainer;
        const ret = (<>
        {currentPost && <Section>{currentPost.container}</Section>}
        {!!overviewItems.length && <Section name="StatisticOverview" nameRight={period && formatDateRange(period.min_date, period.max_date)}>
          <StatisticsOverviewItems items={overviewItems}/>
        </Section>}
        <For each={graphs}>{renderGraph}</For>
        {recentPosts.length && <Section ref={postsContainer} name="RecentPosts">
          {recentPosts.map(({ container }) => container)}
        </Section>}
        <For each={[topPosters, topAdmins, topInviters]}>{(topPeers, idx) => {
                if (!topPeers.length) {
                    return;
                }
                topPeers = topPeers.slice();
                const chatlist = appDialogsManager.createChatList();
                chatlist.append(...topPeers.splice(0, 10).map(({ container }) => container));
                const [moreButton, setMoreButton] = createSignal(topPeers.length && MoreButton({
                    count: topPeers.length,
                    callback: () => {
                        setMoreButton(undefined);
                        chatlist.append(...topPeers.map(({ container }) => container));
                    }
                }));
                return (<Section name={topPeersTitles[idx()]} nameRight={period && formatDateRange(period.min_date, period.max_date)}>
              {chatlist}
              {moreButton()}
            </Section>);
            }}</For>
        {publicForwards().count && <Section name="PublicSharesCount" nameArgs={[publicForwards().count]}>
          <div ref={(el) => {
                    appDialogsManager.setListClickListener({
                        list: el,
                        onFound: (target) => {
                            const storyId = target.dataset.storyId;
                            if (storyId) {
                                createStoriesViewerWithPeer({
                                    target: () => target.querySelector('.avatar'),
                                    peerId: target.dataset.peerId.toPeerId(),
                                    id: +target.dataset.storyId
                                });
                                return false;
                            }
                        },
                        withContext: undefined,
                        autonomous: undefined,
                        openInner: true
                    });
                }}>
            {publicForwards().rendered}
          </div>
          <Show when={!!publicForwards().loadMore}>
            <MoreButton count={publicForwards().count - publicForwards().rendered.length} callback={() => publicForwards().loadMore()}/>
          </Show>
        </Section>}
      </>);
        if (postsContainer) {
            const map = new Map();
            recentPosts.forEach(({ container, postInteractionCounters }) => {
                map.set(container, postInteractionCounters);
            });
            const findTarget = (e) => findUpClassName(e.target, 'statistics-post');
            let counters;
            const onOpenClick = () => {
                this.slider.createTab(AppStatisticsTab).open(this.chatId, counters.msg_id, counters.story_id);
            };
            attachClickEvent(postsContainer, (e) => {
                counters = map.get(findTarget(e));
                if (!counters) {
                    return;
                }
                onOpenClick();
            }, { listenerSetter: this.listenerSetter });
            createContextMenu({
                buttons: [{
                        icon: 'statistics',
                        text: 'ViewStatistics',
                        onClick: onOpenClick
                    }, {
                        icon: 'message',
                        text: 'Message.Context.Goto',
                        onClick: () => {
                            appImManager.setInnerPeer({
                                peerId: this.chatId.toPeerId(true),
                                lastMsgId: counters.msg_id
                            });
                        },
                        verify: () => counters._ === 'postInteractionCountersMessage'
                    }, {
                        icon: 'stories',
                        text: 'ViewStory',
                        onClick: () => {
                            createStoriesViewerWithPeer({
                                peerId: this.chatId.toPeerId(true),
                                id: counters.story_id
                            });
                        },
                        verify: () => counters._ === 'postInteractionCountersStory'
                    }],
                listenTo: postsContainer,
                listenerSetter: this.listenerSetter,
                findElement: (e) => {
                    const target = findTarget(e);
                    counters = map.get(target);
                    return target;
                },
                middleware: this.middlewareHelper.get()
            });
        }
        return ret;
    }
    renderRecentPost(postInteractionCounters_1) {
        return __awaiter(this, arguments, void 0, function* (postInteractionCounters, peerId = this.chatId.toPeerId(true), message, storyItem, noLabels) {
            const subtitleRightFragment = document.createDocumentFragment();
            const a = [
                ['reactions', postInteractionCounters.reactions],
                ['reply', postInteractionCounters.forwards]
            ];
            !noLabels && a.forEach(([icon, count]) => {
                if (!count) {
                    return;
                }
                const i = Icon(icon, 'statistics-post-counter-icon');
                if (icon === 'reply') {
                    i.classList.add('icon-reflect');
                }
                const e = document.createElement('span');
                e.classList.add('statistics-post-counter');
                e.append(i, formatNumber(count, 1));
                subtitleRightFragment.append(e);
            });
            const row = new Row({
                title: true,
                titleRight: noLabels ? undefined : i18n('Views', [numberThousandSplitter(postInteractionCounters.views)]),
                subtitle: true,
                subtitleRight: noLabels ? undefined : subtitleRightFragment,
                clickable: true,
                noWrap: true,
                asLink: !!(message || storyItem)
            });
            const { container } = row;
            container.classList.add('statistics-post');
            row.title.classList.add('statistics-post-title');
            const middleware = this.middlewareHelper.get();
            const mediaEl = document.createElement('div');
            mediaEl.classList.add('statistics-post-media');
            if (message || storyItem) {
                const { node, readyThumbPromise, setStoriesSegments } = avatarNew({
                    middleware,
                    size: 42,
                    isDialog: true,
                    peerId
                });
                row.container.dataset.peerId = '' + peerId;
                if (storyItem) {
                    setStoriesSegments([{ length: 1, type: 'unread' }]);
                    row.container.dataset.storyId = '' + storyItem.id;
                }
                else {
                    row.container.dataset.mid = '' + message.mid;
                }
                mediaEl.append(node);
                yield readyThumbPromise;
                row.title.append(yield wrapPeerTitle({ peerId }));
                row.subtitle.append(formatFullSentTime((message === null || message === void 0 ? void 0 : message.date) || (storyItem === null || storyItem === void 0 ? void 0 : storyItem.date)));
                row.applyMediaElement(mediaEl, 'abitbigger');
            }
            else if (postInteractionCounters._ === 'postInteractionCountersMessage') {
                container.classList.add('statistics-post-message');
                message || (message = this.messages.get(postInteractionCounters.msg_id));
                const isMediaSet = yield wrapReplyDivAndCaption({
                    titleEl: row.subtitle,
                    title: formatFullSentTime(message.date),
                    subtitleEl: row.title,
                    message,
                    mediaEl,
                    middleware,
                    withoutMediaType: true
                });
                if (!isMediaSet) {
                    const { node, readyThumbPromise } = avatarNew({ middleware, peerId, size: 42 });
                    mediaEl.append(node);
                    yield readyThumbPromise;
                }
                row.applyMediaElement(mediaEl, 'abitbigger');
            }
            else {
                container.classList.add('statistics-post-story');
                storyItem || (storyItem = this.stories.get(postInteractionCounters.story_id));
                row.title.append(i18n('Story'));
                row.subtitle.append(formatFullSentTime(storyItem.date));
                const border = document.createElement('div');
                border.classList.add('avatar-stories-simple', 'is-unread');
                mediaEl.append(border);
                yield createRoot((dispose) => {
                    middleware.onDestroy(dispose);
                    const { ready, div } = wrapStoryMedia({
                        storyItem,
                        peerId: this.chatId.toPeerId(true),
                        forPreview: true,
                        noInfo: true,
                        withPreloader: false,
                        noAspecter: true
                    });
                    const deferred = deferredPromise();
                    createEffect(() => {
                        if (ready()) {
                            mediaEl.append(div);
                            deferred.resolve();
                        }
                    });
                    return deferred;
                });
                row.applyMediaElement(mediaEl, 'abitbigger');
            }
            return { container, postInteractionCounters };
        });
    }
    loadStats() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const peerId = this.peerId;
            const manager = this.managers.appStatisticsManager;
            const loadLimit = 100;
            const func = this.isPoll ? manager.getPollStats : (this.isBroadcast ? manager.getBroadcastStats : (this.isMegagroup ? manager.getMegagroupStats : (this.isStory ? manager.getStoryStats : manager.getMessageStats)));
            const postPromise = this.isMessage ? this.managers.appMessagesManager.reloadMessage(peerId, this.mid) : undefined;
            const postPublicForwardsPromise = this.isMessage ? manager.getMessagePublicForwards({ peerId, mid: this.mid, limit: loadLimit }) : undefined;
            const storyPromise = this.isStory ? this.managers.appStoriesManager.getStoryById(peerId, this.storyId) : undefined;
            const storyPublicForwardsPromise = this.isStory ? manager.getStoryPublicForwards({ peerId, id: this.storyId, limit: loadLimit }) : undefined;
            const statsPromise = func({
                peerId,
                dark: themeController.isNight(),
                storyId: this.storyId,
                mid: this.mid
            });
            const loadPollStats = (message) => {
                var _a;
                if ((message === null || message === void 0 ? void 0 : message._) !== 'message' || ((_a = message.media) === null || _a === void 0 ? void 0 : _a._) !== 'messageMediaPoll' || !message.media.results.pFlags.can_view_stats) {
                    return;
                }
                return manager.getPollStats({
                    peerId,
                    mid: this.mid,
                    dark: themeController.isNight()
                });
            };
            const pollStatsPromise = this.isMessage ?
                this.managers.appMessagesManager.getMessageByPeer(peerId, this.mid).then((message) => {
                    return loadPollStats(message) || postPromise.then(loadPollStats);
                }).catch(() => undefined) :
                undefined;
            const [{ stats, dcId }, pollStatsResult] = yield Promise.all([statsPromise, pollStatsPromise]);
            this.graphDcIds = new Map();
            if (this.isMessage && pollStatsResult) {
                stats.votes_graph = pollStatsResult.stats.votes_graph;
                this.graphDcIds.set('votes_graph', pollStatsResult.dcId);
            }
            this.stats = stats;
            this.dcId = dcId;
            const promises = [];
            for (const key in stats) {
                const value = stats[key];
                if (value._ === 'statsGraphAsync') {
                    const isOptionalPollGraph = this.isMessage && key === 'votes_graph';
                    const promise = manager.loadAsyncGraph(value.token, undefined, (_a = this.graphDcIds.get(key)) !== null && _a !== void 0 ? _a : dcId).then((statsGraph) => {
                        if (statsGraph._ === 'statsGraphError') {
                            if (this.isPoll && statsGraph.error) {
                                throw new Error(statsGraph.error);
                            }
                            delete stats[key];
                            return;
                        }
                        stats[key] = statsGraph;
                    }, (err) => {
                        if (isOptionalPollGraph) {
                            delete stats[key];
                            return;
                        }
                        throw err;
                    });
                    promises.push(promise);
                }
                else if (value._ === 'statsGraphError') {
                    if (this.isPoll && value.error) {
                        throw new Error(value.error);
                    }
                    delete stats[key];
                }
            }
            const recentPosts = stats.recent_posts_interactions || [];
            recentPosts.forEach((postInteractionCounters) => {
                let promise;
                if (postInteractionCounters._ === 'postInteractionCountersMessage') {
                    promise = this.managers.appMessagesManager.reloadMessage(peerId, postInteractionCounters.msg_id)
                        .then((message) => {
                        if (!message) {
                            indexOfAndSplice(recentPosts, postInteractionCounters);
                            return;
                        }
                        this.messages.set(message.mid, message);
                    });
                }
                else {
                    promise = this.managers.appStoriesManager.getStoryById(peerId, postInteractionCounters.story_id)
                        .then((storyItem) => {
                        if (!storyItem) {
                            indexOfAndSplice(recentPosts, postInteractionCounters);
                            return;
                        }
                        this.stories.set(storyItem.id, storyItem);
                    });
                }
                promises.push(promise);
            });
            const renderedPublicForwards = Promise.all([
                postPromise,
                postPublicForwardsPromise,
                storyPromise,
                storyPublicForwardsPromise
            ]).then((_a) => __awaiter(this, [_a], void 0, function* ([message, messagePublicForwards, storyItem, storyPublicForwards]) {
                const [f, setF] = createLoadableList();
                if (!message && !storyItem) {
                    return f;
                }
                assumeType(stats);
                if (message) {
                    assumeType(message);
                    this.messages.set(message.mid, message);
                    const totalPublicForwards = messagePublicForwards.count;
                    stats.views = makeAbsStats(message.views);
                    stats.reactions = makeAbsStats(message.reactions ? message.reactions.results.reduce((acc, v) => acc + v.count, 0) : 0);
                    stats.public_shares = makeAbsStats(totalPublicForwards);
                    stats.private_shares = makeAbsStats(message.forwards - totalPublicForwards, true);
                    setF((value) => (value.count = totalPublicForwards, value));
                    let offset;
                    const r = (statsPublicForwards) => __awaiter(this, void 0, void 0, function* () {
                        offset = statsPublicForwards.next_offset;
                        const promises = statsPublicForwards.forwards.map(this.renderPublicForward);
                        const rendered = yield Promise.all(promises);
                        setF((value) => {
                            value.rendered.push(...rendered.map(({ container }) => container));
                            value.loadMore = offset ? () => {
                                return manager.getMessagePublicForwards({
                                    peerId,
                                    mid: this.mid,
                                    limit: loadLimit,
                                    offset
                                }).then(r);
                            } : undefined;
                            return value;
                        });
                    });
                    yield r(messagePublicForwards);
                }
                else {
                    const totalPublicForwards = storyPublicForwards.count;
                    const storyViews = storyItem.views;
                    stats.views = makeAbsStats(storyViews.views_count);
                    stats.reactions = makeAbsStats(storyViews.reactions_count || 0);
                    stats.public_shares = makeAbsStats(totalPublicForwards);
                    stats.private_shares = makeAbsStats(Math.abs((storyViews.forwards_count || 0) - totalPublicForwards), true);
                    setF((value) => (value.count = totalPublicForwards, value));
                    let offset;
                    const r = (statsPublicForwards) => __awaiter(this, void 0, void 0, function* () {
                        offset = statsPublicForwards.next_offset;
                        const promises = statsPublicForwards.forwards.map(this.renderPublicForward);
                        const rendered = yield Promise.all(promises);
                        setF((value) => {
                            value.rendered.push(...rendered.map(({ container }) => container));
                            value.loadMore = offset ? () => {
                                return manager.getStoryPublicForwards({
                                    peerId,
                                    id: storyItem.id,
                                    limit: loadLimit,
                                    offset
                                }).then(r);
                            } : undefined;
                            return value;
                        });
                    });
                    yield r(storyPublicForwards);
                }
                return f;
            }));
            promises.push(renderedPublicForwards);
            const topPosters = stats.top_posters || [];
            const topAdmins = stats.top_admins || [];
            const topInvites = stats.top_inviters || [];
            const renderedTopPosters = topPosters.map(this.renderPeer);
            const renderedTopAdmins = topAdmins.map(this.renderPeer);
            const renderedTopInviters = topInvites.map(this.renderPeer);
            return Promise.all(promises).then(() => {
                const recentPostsPromises = recentPosts.map((postInteractionCounters) => {
                    return this.renderRecentPost(postInteractionCounters);
                });
                const currentPostPromise = this.isMessage ? this.renderRecentPost({
                    _: 'postInteractionCountersMessage',
                    msg_id: this.mid,
                    forwards: 0,
                    reactions: 0,
                    views: 0
                }, undefined, undefined, undefined, true) : undefined;
                const promises = [
                    Promise.all(recentPostsPromises),
                    Promise.all(renderedTopPosters),
                    Promise.all(renderedTopAdmins),
                    Promise.all(renderedTopInviters),
                    renderedPublicForwards,
                    currentPostPromise
                ];
                return Promise.all(promises);
            });
        });
    }
    init(chatIdOrPeerId, mid, storyId, mode) {
        return __awaiter(this, void 0, void 0, function* () {
            this.container.classList.add('statistics-container');
            this.isPoll = mode === 'poll';
            this.chatId = this.isPoll ? chatIdOrPeerId.toChatId() : chatIdOrPeerId;
            this.peerId = this.isPoll ? chatIdOrPeerId : this.chatId.toPeerId(true);
            this.mid = mid;
            this.storyId = storyId;
            this.messages = new Map();
            this.stories = new Map();
            this.graphDcIds = new Map();
            this.openPromise = deferredPromise();
            if (!this.isPoll && mid) {
                this.isMessage = true;
            }
            else if (!this.isPoll && storyId) {
                this.isStory = true;
            }
            else if (!this.isPoll) {
                this.isBroadcast = yield this.managers.appChatsManager.isBroadcast(this.chatId);
                this.isMegagroup = yield this.managers.appChatsManager.isMegagroup(this.chatId);
            }
            this.setTitle(this.isPoll ? 'PollStats.Title' : (this.isBroadcast ? 'Statistics' : (this.isMegagroup ? 'GroupStats.Title' : (this.isStory ? 'StoryStatistics' : 'PostStatistics'))));
            const promise = Promise.all([
                ensureTChart(),
                this.openPromise,
                this.loadStats()
            ]);
            promise.catch(() => undefined);
            const [hide, setHide] = createSignal(false);
            const [placeholderState, setPlaceholderState] = createSignal('loading');
            const [statisticsError, setStatisticsError] = createSignal();
            const middleware = this.middlewareHelper.get();
            const element = yield emptyPlaceholder({
                title: () => placeholderState() === 'error' ? (statisticsError() || i18n('Error.AnError')) : i18n(placeholderState() === 'empty' ? 'PollStats.NoVotes' : 'LoadingStats'),
                description: () => placeholderState() === 'loading' ? i18n('LoadingStatsDescription') : undefined,
                assetName: 'StatsEmoji',
                middleware,
                hide,
                isFullSize: true
            });
            if (!middleware() || !element) {
                return;
            }
            this.scrollable.append(element);
            promise.then((_a) => __awaiter(this, [_a], void 0, function* ([_, __, loaded]) {
                var _b;
                if (!middleware()) {
                    return;
                }
                if (this.isPoll && ((_b = this.stats.votes_graph) === null || _b === void 0 ? void 0 : _b._) !== 'statsGraph') {
                    setPlaceholderState('empty');
                    return;
                }
                const div = document.createElement('div');
                if (!middleware()) {
                    return;
                }
                this.scrollable.append(div);
                const dispose = render(() => this._construct(...loaded), div);
                this.eventListener.addEventListener('destroy', dispose);
                if (liteMode.isAvailable('animations')) {
                    const keyframes = [{ opacity: '1' }, { opacity: '0' }];
                    const options = { duration: 200, fill: 'forwards', easing: 'ease-in-out' };
                    const animations = [
                        element.animate(keyframes, options),
                        div.animate(keyframes.slice().reverse(), options)
                    ];
                    yield Promise.all(animations.map((animation) => animation.finished)).catch(() => undefined);
                    if (!middleware()) {
                        return;
                    }
                }
                setHide(true);
            }), (error) => {
                if (middleware() && this.isPoll) {
                    setStatisticsError(getStatisticsErrorText(error));
                    setPlaceholderState('error');
                }
            });
        });
    }
}
