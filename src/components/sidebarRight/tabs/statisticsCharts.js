import {FontFamily} from '@config/font';
import {hexToRgb, mixColors} from '@helpers/color';
import {formatSystemDateTime, formatSystemDateTimestamp, formatSystemTime} from '@helpers/date';
import formatNumber from '@helpers/number/formatNumber';
import backend from '@backend';
import {StatsKind} from '@backend/model';
import {DAY_COLORS, NIGHT_COLORS} from '@lib/tchart/chart/constants';

export const GRAPH_TITLE_KEYS = {
  growth_graph: 'GrowthChartTitle',
  followers_graph: 'FollowersChartTitle',
  mute_graph: 'Notifications',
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
  views_graph: 'ViewsAndSharesChartTitle',
  votes_graph: 'PollStats.Votes'
};

export const CHANNEL_GRAPH_TITLES = {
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

export const GROUP_GRAPH_TITLES = {
  growth_graph: 'GrowthChartTitle',
  members_graph: 'GroupMembersChartTitle',
  new_members_by_source_graph: 'NewMembersBySourceChartTitle',
  languages_graph: 'MembersLanguageChartTitle',
  messages_graph: 'MessagesChartTitle',
  actions_graph: 'ActionsChartTitle',
  top_hours_graph: 'TopHoursChartTitle',
  weekdays_graph: 'TopDaysOfWeekChartTitle'
};

export const MESSAGE_GRAPH_TITLES = {
  views_graph: 'ViewsAndSharesChartTitle',
  reactions_by_emotion_graph: 'ReactionsByEmotionChartTitle',
  votes_graph: 'PollStats.Votes'
};

export const STORY_GRAPH_TITLES = {
  views_graph: 'ViewsAndSharesChartTitle',
  reactions_by_emotion_graph: 'ReactionsByEmotionChartTitle'
};

export const POLL_GRAPH_TITLES = {
  votes_graph: 'PollStats.Votes'
};

const EMPTY_GRAPH_ERROR_RE = /\b(EMPTY|NOT_ENOUGH_DATA|NO_DATA|STATS_GRAPH_EMPTY|GRAPH_EMPTY|BROADCAST_REQUIRED|CHAT_ADMIN_REQUIRED)\b/i;

const OPTIONAL_ZERO_METRICS = new Set([
  'reactions_per_post',
  'views_per_story',
  'shares_per_story',
  'reactions_per_story'
]);

let tChartLoaderPromise;
let loadedTChart;

export function ensureTChart() {
  if(loadedTChart) {
    return Promise.resolve(loadedTChart);
  }
  if(!tChartLoaderPromise) {
    tChartLoaderPromise = import('@lib/tchart/chart').then((mod) => {
      loadedTChart = mod.default;
      return loadedTChart;
    });
  }
  return tChartLoaderPromise;
}

export function normalizeTelegramColor(color) {
  if(typeof color !== 'string') return color;
  const trimmed = color.trim();
  const hashIndex = trimmed.indexOf('#');
  if(hashIndex !== -1) {
    return trimmed.slice(hashIndex);
  }
  return trimmed;
}

export function parseCssColorToRgb(value, fallback) {
  if(typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if(!trimmed) return fallback;
  if(trimmed[0] === '#') {
    const rgb = hexToRgb(trimmed);
    if(rgb.length >= 3 && rgb.every((n) => Number.isFinite(n))) {
      return rgb.slice(0, 3);
    }
    return fallback;
  }
  const rgbMatch = trimmed.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  if(rgbMatch) {
    return [Math.round(+rgbMatch[1]), Math.round(+rgbMatch[2]), Math.round(+rgbMatch[3])];
  }
  const tupleMatch = trimmed.match(/^(\d+)\s*,\s*(\d+)\s*,\s*(\d+)$/);
  if(tupleMatch) {
    return [+tupleMatch[1], +tupleMatch[2], +tupleMatch[3]];
  }
  return fallback;
}

function readComputedVar(name) {
  if(typeof window === 'undefined' || typeof document === 'undefined' || !document.documentElement) {
    return '';
  }
  return window.getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export function buildThemeChartColors({isDark = false, getProperty} = {}) {
  const readVar = typeof getProperty === 'function' ? getProperty : readComputedVar;
  const defaults = isDark ? NIGHT_COLORS : DAY_COLORS;
  const fallbackPrimary = isDark ? '#58a6ff' : '#3390ec';
  const fallbackSecondary = isDark ? '#707579' : '#707579';

  const surface = readVar('--surface-color') || defaults.background;
  const primary = readVar('--primary-color') || fallbackPrimary;
  const primaryText = readVar('--primary-text-color') || defaults.text;
  const secondaryText = readVar('--secondary-text-color') || defaults.dates;
  const secondary = readVar('--secondary-color') || secondaryText || fallbackSecondary;
  const border = readVar('--border-color') || '';

  const surfaceRgb = parseCssColorToRgb(surface, defaults.backgroundRgb);
  const primaryRgb = parseCssColorToRgb(primary, parseCssColorToRgb(fallbackPrimary, [51, 144, 236]));
  const secondaryRgb = parseCssColorToRgb(secondary, [112, 117, 121]);
  const secondaryTextRgb = parseCssColorToRgb(secondaryText, isDark ? [170, 170, 170] : [112, 117, 121]);
  const borderRgb = border ? parseCssColorToRgb(border, null) : null;

  const miniMaskRgb = mixColors(secondaryRgb, mixColors(primaryRgb, surfaceRgb, 0.1), 0.2);
  const miniFrameRgb = mixColors(secondaryRgb, mixColors(primaryRgb, surfaceRgb, 0.3), 0.4);
  const gridColor = borderRgb && !isDark ?
    `rgba(${borderRgb.join(', ')}, 0.85)` :
    `rgba(${secondaryTextRgb.join(', ')}, 0.2)`;

  return {
    primary,
    secondary,
    background: surface,
    backgroundRgb: surfaceRgb,
    text: primaryText,
    dates: secondaryText,
    grid: gridColor,
    axis: {
      x: secondaryText,
      y: secondaryText
    },
    barsSelectionBackground: `rgba(${surfaceRgb.join(', ')}, 0.5)`,
    miniMask: `rgba(${miniMaskRgb.join(', ')}, 0.6)`,
    miniFrame: `rgb(${miniFrameRgb.join(', ')})`
  };
}

export function applyChartCssVars(wrapper, colors, fontFamily = FontFamily) {
  if(!wrapper || !colors) return;
  const props = [
    ['primary-color', colors.primary],
    ['background-color', colors.background],
    ['background-color-rgb', colors.backgroundRgb.join(', ')],
    ['text-color', colors.text],
    ['secondary-color', colors.secondary],
    ['font-family', fontFamily]
  ];
  for(const [name, value] of props) {
    if(value) {
      wrapper.style.setProperty(`--tchart-${name}`, value);
    }
  }
}

export function isEmptyGraphError(error) {
  if(!error) return true;
  const graphError = typeof error === 'object' && error._ && backend.model.peer.statsKind(error) === StatsKind.GRAPH_ERROR ?
    backend.model.peer.statsGraphDetails(error).error :
    undefined;
  const text = typeof error === 'string' ? error : graphError ?? error.error ?? error.type ?? error.message ?? '';
  if(!text) return true;
  return EMPTY_GRAPH_ERROR_RE.test(text);
}

export function getGraphTitleKey(key, mode) {
  const table = mode === 'poll' ? POLL_GRAPH_TITLES :
    mode === 'broadcast' ? CHANNEL_GRAPH_TITLES :
    mode === 'megagroup' ? GROUP_GRAPH_TITLES :
    mode === 'story' ? STORY_GRAPH_TITLES :
    mode === 'message' ? MESSAGE_GRAPH_TITLES :
    GRAPH_TITLE_KEYS;
  return table[key] || GRAPH_TITLE_KEYS[key] || 'Statistics';
}

export function getOrderedGraphEntries(stats, mode) {
  if(!stats || typeof stats !== 'object') return [];
  const table = mode === 'poll' ? POLL_GRAPH_TITLES :
    mode === 'broadcast' ? CHANNEL_GRAPH_TITLES :
    mode === 'megagroup' ? GROUP_GRAPH_TITLES :
    mode === 'story' ? STORY_GRAPH_TITLES :
    mode === 'message' ? MESSAGE_GRAPH_TITLES :
    GRAPH_TITLE_KEYS;

  const seen = new Set();
  const entries = [];
  const pushKey = (key) => {
    if(seen.has(key)) return;
    if(!table[key] && !key.endsWith('_graph')) return;
    const graph = stats[key];
    if(!graph) return;
    const kind = backend.model.peer.statsKind(graph);
    if(kind !== StatsKind.GRAPH && kind !== StatsKind.GRAPH_ASYNC && kind !== StatsKind.GRAPH_ERROR) return;
    seen.add(key);
    entries.push({
      key,
      graph,
      titleKey: getGraphTitleKey(key, mode),
      percentage: key === 'languages_graph'
    });
  };

  for(const key of Object.keys(table)) {
    pushKey(key);
  }
  for(const key of Object.keys(stats)) {
    pushKey(key);
  }
  return entries;
}

function cloneRawGraphObject(raw) {
  if(!raw || typeof raw !== 'object') return null;
  const cloned = {...raw};
  if(Array.isArray(raw.columns)) {
    cloned.columns = raw.columns.map((col) => Array.isArray(col) ? col.slice() : col);
  }
  if(raw.types && typeof raw.types === 'object') {
    cloned.types = {...raw.types};
  }
  if(raw.names && typeof raw.names === 'object') {
    cloned.names = {...raw.names};
  }
  if(raw.colors && typeof raw.colors === 'object') {
    cloned.colors = {...raw.colors};
  }
  if(raw.subchart && typeof raw.subchart === 'object') {
    cloned.subchart = {...raw.subchart};
    if(Array.isArray(raw.subchart.defaultZoom)) {
      cloned.subchart.defaultZoom = raw.subchart.defaultZoom.slice();
    }
  }
  if(Array.isArray(raw.hidden)) {
    cloned.hidden = raw.hidden.slice();
  }
  return cloned;
}

export function parseGraphData(statsGraph, {title, percentage = false, formatters, xOnZoom} = {}) {
  if(!statsGraph) return null;
  let parsed = null;
  if(typeof statsGraph === 'string') {
    try {
      parsed = JSON.parse(statsGraph);
    } catch{
      return null;
    }
  } else if(typeof statsGraph === 'object') {
    if(statsGraph._ && backend.model.peer.statsKind(statsGraph) === StatsKind.GRAPH) {
      const {data} = backend.model.peer.statsGraphDetails(statsGraph);
      if(typeof data !== 'string') return null;
      try {
        parsed = JSON.parse(data);
      } catch{
        return null;
      }
    } else if(statsGraph.json && typeof statsGraph.json.data === 'string') {
      try {
        parsed = JSON.parse(statsGraph.json.data);
      } catch{
        return null;
      }
    } else {
      parsed = cloneRawGraphObject(statsGraph);
    }
  }

  if(!parsed || !Array.isArray(parsed.columns) || parsed.columns.length < 2 || !parsed.types) {
    return null;
  }

  const xCol = parsed.columns.find((col) => Array.isArray(col) && parsed.types[col[0]] === 'x');
  if(!xCol || xCol.length < 2) {
    return null;
  }

  const normalizedColors = {};
  if(parsed.colors && typeof parsed.colors === 'object') {
    for(const [id, color] of Object.entries(parsed.colors)) {
      normalizedColors[id] = normalizeTelegramColor(color);
    }
  }
  parsed.colors = normalizedColors;

  const isPercentage = Boolean(percentage || parsed.percentage);
  if(isPercentage) {
    for(const id of Object.keys(parsed.types)) {
      if(parsed.types[id] === 'bar') {
        parsed.types[id] = 'area';
      }
    }
  }

  const result = {
    ...parsed,
    title: title !== undefined ? title : (parsed.title || ''),
    tooltipOnHover: true
  };

  if(formatters) {
    if(formatters.getLabelDate) result.getLabelDate = formatters.getLabelDate;
    if(formatters.getLabelTime) result.getLabelTime = formatters.getLabelTime;
  }
  if(typeof xOnZoom === 'function') {
    result.x_on_zoom = xOnZoom;
  }

  return result;
}

export function formatStatDelta(value) {
  if(!value || backend.model.peer.statsKind(value) !== StatsKind.ABS_VALUE) return null;
  const {current = 0, previous = 0} = backend.model.peer.statsValueDetails(value);
  const diff = current - previous;
  if(!diff) return null;
  const isNegative = diff < 0;
  const sign = isNegative ? '-' : '+';
  const absDiff = Math.abs(diff);
  const pct = previous ? Math.round((absDiff / Math.abs(previous)) * 1000) / 10 : null;
  const formattedDiff = formatNumber(absDiff, 1);
  const text = pct !== null ?
    `${sign}${formattedDiff} (${sign}${pct}%)` :
    `${sign}${formattedDiff}`;
  return {text, isNegative, diff, pct};
}

export function formatPercentMetric(value) {
  if(!value || backend.model.peer.statsKind(value) !== StatsKind.PERCENT_VALUE) return null;
  const {part = 0, total = 0} = backend.model.peer.statsValueDetails(value);
  const pct = total ? Math.round((part / total) * 1000) / 10 : 0;
  return {
    text: `${pct}%`,
    description: total ? `${formatNumber(part, 1)} / ${formatNumber(total, 1)}` : ''
  };
}

export function formatPeriod(statsOrPeriod) {
  const details = backend.model.peer.statsPeriod(statsOrPeriod);
  if(!details || !details.minDate || !details.maxDate) return '';
  const options = {day: 'numeric', month: 'short', year: 'numeric'};
  return `${formatSystemDateTimestamp(details.minDate, options)} – ${formatSystemDateTimestamp(details.maxDate, options)}`;
}

export function formatOverviewMetric(key, titleKey, value) {
  if(value === undefined || value === null) return null;

  const valueKind = backend.model.peer.statsKind(value);
  if(valueKind === StatsKind.PERCENT_VALUE) {
    const formatted = formatPercentMetric(value);
    return {
      key,
      titleKey,
      text: formatted.text,
      description: formatted.description,
      delta: null
    };
  }

  if(valueKind === StatsKind.ABS_VALUE) {
    const {current = 0, previous = 0, approximate} = backend.model.peer.statsValueDetails(value);
    if(OPTIONAL_ZERO_METRICS.has(key) && current <= 0 && previous <= 0) {
      return null;
    }
    const prefix = approximate ? '≈' : '';
    return {
      key,
      titleKey,
      text: `${prefix}${formatNumber(current, 1)}`,
      description: '',
      delta: formatStatDelta(value)
    };
  }

  const text = typeof value === 'number' ? formatNumber(value, 1) : String(value);
  return {
    key,
    titleKey,
    text,
    description: '',
    delta: null
  };
}

export function buildOverviewMetrics(stats, {isPoll = false} = {}) {
  if(!stats || typeof stats !== 'object') return [];
  const overview = backend.model.peer.statsOverviewDetails(stats);
  if(isPoll) {
    const metric = formatOverviewMetric('votes', 'PollStats.Votes', overview.votes || overview.views);
    return metric ? [metric] : [];
  }

  let specs;
  const statsKind = backend.model.peer.statsKind(stats);
  if(statsKind === StatsKind.BROADCAST || overview.followers || overview.viewsPerPost || overview.enabledNotifications) {
    specs = [
      ['followers', 'FollowersChartTitle', overview.followers],
      ['enabled_notifications', 'EnabledNotifications', overview.enabledNotifications],
      ['views_per_post', 'ViewsPerPost', overview.viewsPerPost],
      ['shares_per_post', 'SharesPerPost', overview.sharesPerPost],
      ['reactions_per_post', 'ReactionsPerPost', overview.reactionsPerPost],
      ['views_per_story', 'ViewsPerStory', overview.viewsPerStory],
      ['shares_per_story', 'SharesPerStory', overview.sharesPerStory],
      ['reactions_per_story', 'ReactionsPerStory', overview.reactionsPerStory]
    ];
  } else if(statsKind === StatsKind.SUPERGROUP || overview.members || overview.messages || overview.viewers || overview.posters) {
    specs = [
      ['members', 'MembersOverviewTitle', overview.members],
      ['messages', 'MessagesOverview', overview.messages],
      ['viewers', 'ViewingMembers', overview.viewers],
      ['posters', 'PostingMembers', overview.posters]
    ];
  } else {
    specs = [
      ['views', 'StatisticViews', overview.views],
      ['public_shares', 'PublicShares', overview.publicShares],
      ['reactions', 'Reactions', overview.reactions],
      ['private_shares', 'PrivateShares', overview.privateShares]
    ];
  }

  const metrics = [];
  for(const [key, titleKey, value] of specs) {
    const item = formatOverviewMetric(key, titleKey, value);
    if(item) metrics.push(item);
  }
  return metrics;
}

export function createAsyncGraphQueue({concurrency = 2} = {}) {
  const maxConcurrency = Math.max(1, concurrency);
  const pending = [];
  let active = 0;
  let cancelled = false;

  const drain = () => {
    if(cancelled) return;
    while(active < maxConcurrency && pending.length > 0) {
      const entry = pending.shift();
      active++;
      Promise.resolve()
        .then(() => {
          if(cancelled) return undefined;
          return entry.task();
        })
        .then((res) => {
          entry.resolve(res);
        }, (err) => {
          entry.reject(err);
        })
        .finally(() => {
          active--;
          drain();
        });
    }
  };

  return {
    enqueue(task, {priority = false} = {}) {
      if(cancelled) {
        return Promise.resolve(undefined);
      }
      return new Promise((resolve, reject) => {
        const entry = {task, resolve, reject};
        if(priority) {
          pending.unshift(entry);
        } else {
          pending.push(entry);
        }
        drain();
      });
    },
    cancel() {
      cancelled = true;
      while(pending.length > 0) {
        const entry = pending.shift();
        entry.resolve(undefined);
      }
    },
    getPendingCount() {
      return pending.length;
    },
    getActiveCount() {
      return active;
    }
  };
}

export function createChartDateFormatters(I18nModule) {
  const IntlDateElement = I18nModule?.IntlDateElement;
  const dateElement = IntlDateElement ? new IntlDateElement({options: {}}) : null;

  const getLabelDate = (value, options = {}) => {
    const displayYear = options.displayYear ?? true;
    const isMonthShort = options.isMonthShort ?? true;
    const date = new Date(value);
    const intlOptions = {
      weekday: options.displayWeekDay ? (options.isShort ? 'short' : 'long') : undefined,
      year: displayYear ? 'numeric' : undefined,
      hour: options.displayHours ? '2-digit' : undefined,
      minute: options.displayHours ? '2-digit' : undefined,
      month: isMonthShort ? 'short' : 'long',
      day: 'numeric'
    };
    if(dateElement) {
      dateElement.update({date, options: intlOptions});
      return dateElement.element.textContent;
    }
    return formatSystemDateTime(date, intlOptions);
  };

  const getLabelTime = (value) => {
    const date = new Date(value);
    const intlOptions = {hour: '2-digit', minute: '2-digit'};
    if(dateElement) {
      dateElement.update({date, options: intlOptions});
      return dateElement.element.textContent;
    }
    return formatSystemTime(date);
  };

  return {getLabelDate, getLabelTime};
}

export async function mountStatisticsChart({
  container,
  statsGraph,
  title,
  percentage = false,
  dcId,
  loadAsyncGraph,
  isDark,
  allLabel = 'All',
  zoomText = 'Zoom out',
  formatters,
  colors
}) {
  const TChart = await ensureTChart();
  const zoomToken = statsGraph && typeof statsGraph === 'object' && statsGraph._ && backend.model.peer.statsKind(statsGraph) === StatsKind.GRAPH ?
    backend.model.peer.statsGraphDetails(statsGraph).zoomToken :
    undefined;
  const xOnZoom = zoomToken && typeof loadAsyncGraph === 'function' ? async(x) => {
    const zoomedGraph = await loadAsyncGraph(zoomToken, x, dcId);
    if(!zoomedGraph || backend.model.peer.statsKind(zoomedGraph) !== StatsKind.GRAPH) {
      return undefined;
    }
    return parseGraphData(zoomedGraph, {
      title,
      percentage,
      formatters
    });
  } : undefined;

  const preparedData = parseGraphData(statsGraph, {
    title,
    percentage,
    formatters,
    xOnZoom
  });
  if(!preparedData) {
    return null;
  }

  const chartColors = colors || buildThemeChartColors({isDark});
  container.replaceChildren();
  const chart = TChart.render({
    container,
    data: preparedData,
    settings: {
      darkMode: Boolean(isDark),
      ALL_LABEL: allLabel,
      DATES_SIDE: 'right',
      DATES_WEIGHT: 'normal',
      DATES_FONT_SIZE: 13,
      ZOOM_TEXT: zoomText,
      FONT: {
        family: FontFamily,
        bold: '500',
        normal: '400'
      },
      COLORS: {...chartColors}
    }
  });

  applyChartCssVars(chart.$wrapper, chartColors, FontFamily);

  let resizeObserver = null;
  if(typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      if(!chart._destroyed) {
        chart.onResize();
      }
    });
    resizeObserver.observe(container);
  }

  return {
    chart,
    updateTheme(nextIsDark, nextColors) {
      if(chart._destroyed) return;
      const resolvedColors = nextColors || buildThemeChartColors({isDark: nextIsDark});
      chart.setDarkMode(Boolean(nextIsDark), {...resolvedColors});
      applyChartCssVars(chart.$wrapper, resolvedColors, FontFamily);
    },
    destroy() {
      resizeObserver?.disconnect();
      resizeObserver = null;
      chart.destroy?.();
    }
  };
}
