import {
  buildOverviewMetrics,
  buildThemeChartColors,
  createAsyncGraphQueue,
  formatPercentMetric,
  formatPeriod,
  formatStatDelta,
  getGraphTitleKey,
  getOrderedGraphEntries,
  isEmptyGraphError,
  normalizeTelegramColor,
  parseCssColorToRgb,
  parseGraphData
} from '@components/sidebarRight/tabs/statisticsCharts';

describe('statisticsCharts helpers', () => {
  describe('normalizeTelegramColor', () => {
    it('extracts hex codes from Telegram named color strings', () => {
      expect(normalizeTelegramColor('LIGHT_BLUE#3497ed')).toBe('#3497ed');
      expect(normalizeTelegramColor('BLUE#108be3')).toBe('#108be3');
      expect(normalizeTelegramColor('GREEN#4bd964')).toBe('#4bd964');
      expect(normalizeTelegramColor('  RED#e53935  ')).toBe('#e53935');
    });

    it('preserves plain hex strings and non-string values', () => {
      expect(normalizeTelegramColor('#3497ed')).toBe('#3497ed');
      expect(normalizeTelegramColor('rgb(10, 20, 30)')).toBe('rgb(10, 20, 30)');
      expect(normalizeTelegramColor(null)).toBe(null);
      expect(normalizeTelegramColor(undefined)).toBe(undefined);
    });
  });

  describe('parseCssColorToRgb & buildThemeChartColors', () => {
    it('parses hex, rgb, rgba, and comma-separated rgb tuples', () => {
      expect(parseCssColorToRgb('#16211c', [0, 0, 0])).toEqual([22, 33, 28]);
      expect(parseCssColorToRgb('#fff', [0, 0, 0])).toEqual([255, 255, 255]);
      expect(parseCssColorToRgb('rgb(20, 40, 60)', [0, 0, 0])).toEqual([20, 40, 60]);
      expect(parseCssColorToRgb('rgba(12, 34, 56, 0.5)', [0, 0, 0])).toEqual([12, 34, 56]);
      expect(parseCssColorToRgb('15, 25, 35', [0, 0, 0])).toEqual([15, 25, 35]);
      expect(parseCssColorToRgb('', [1, 2, 3])).toEqual([1, 2, 3]);
    });

    it('derives theme-aware chart colors from live CSS variables', () => {
      const greenDarkVars = {
        '--surface-color': '#141e18',
        '--primary-text-color': '#e8f5ec',
        '--secondary-text-color': '#8aa693',
        '--border-color': '#1f2e25',
        '--primary-color': '#2ea86f',
        '--secondary-color': '#6d8a77'
      };
      const colors = buildThemeChartColors({
        isDark: true,
        getProperty: (name) => greenDarkVars[name] || ''
      });
      expect(colors.background).toBe('#141e18');
      expect(colors.backgroundRgb).toEqual([20, 30, 24]);
      expect(colors.text).toBe('#e8f5ec');
      expect(colors.dates).toBe('#8aa693');
      expect(colors.primary).toBe('#2ea86f');
      expect(colors.axis).toEqual({x: '#8aa693', y: '#8aa693'});
      expect(colors.barsSelectionBackground).toBe('rgba(20, 30, 24, 0.5)');
    });
  });

  describe('parseGraphData', () => {
    const samplePayload = {
      columns: [
        ['x', 1700000000000, 1700086400000],
        ['y0', 100, 120],
        ['y1', 5, 10]
      ],
      types: {x: 'x', y0: 'bar', y1: 'bar'},
      names: {y0: 'Joined', y1: 'Left'},
      colors: {y0: 'GREEN#4bd964', y1: 'RED#fe3b30'}
    };

    it('parses statsGraph JSON strings, normalizes colors, and wires title/tooltip/zoom', () => {
      const zoomHandler = vi.fn();
      const graph = {
        _: 'statsGraph',
        json: {_: 'dataJSON', data: JSON.stringify(samplePayload)},
        zoom_token: 'tok_123'
      };
      const parsed = parseGraphData(graph, {
        title: 'Followers',
        xOnZoom: zoomHandler
      });
      expect(parsed).not.toBeNull();
      expect(parsed.title).toBe('Followers');
      expect(parsed.tooltipOnHover).toBe(true);
      expect(parsed.x_on_zoom).toBe(zoomHandler);
      expect(parsed.colors).toEqual({y0: '#4bd964', y1: '#fe3b30'});
      expect(parsed.types).toEqual({x: 'x', y0: 'bar', y1: 'bar'});
    });

    it('clones object inputs so TChart in-place column.shift() never mutates raw data', () => {
      const raw = {
        columns: [
          ['x', 1000, 2000],
          ['y0', 10, 20]
        ],
        types: {x: 'x', y0: 'line'},
        names: {y0: 'Total'},
        colors: {y0: 'LIGHT_BLUE#3497ed'}
      };
      const parsedA = parseGraphData(raw, {title: 'Growth'});
      parsedA.columns.forEach((col) => col.shift());
      expect(raw.columns[0]).toEqual(['x', 1000, 2000]);
      expect(raw.columns[1]).toEqual(['y0', 10, 20]);
      expect(raw.colors.y0).toBe('LIGHT_BLUE#3497ed');

      const parsedB = parseGraphData(raw, {title: 'Growth'});
      expect(parsedB.columns[0]).toEqual(['x', 1000, 2000]);
      expect(parsedB.colors.y0).toBe('#3497ed');
    });

    it('converts bar series to area when percentage flag is enabled', () => {
      const graph = {
        _: 'statsGraph',
        json: {_: 'dataJSON', data: JSON.stringify(samplePayload)}
      };
      const parsed = parseGraphData(graph, {title: 'Languages', percentage: true});
      expect(parsed.types).toEqual({x: 'x', y0: 'area', y1: 'area'});
    });

    it('returns null for malformed or empty graph payloads', () => {
      expect(parseGraphData(null)).toBeNull();
      expect(parseGraphData({_: 'statsGraph', json: {data: '{broken'}})).toBeNull();
      expect(parseGraphData({columns: [['x']], types: {x: 'x'}})).toBeNull();
      expect(parseGraphData({columns: [['y0', 1, 2]], types: {y0: 'line'}})).toBeNull();
    });
  });

  describe('async graph queue & empty/error helpers', () => {
    it('limits concurrency to 2 and runs priority tasks ahead of normal queued tasks', async() => {
      const queue = createAsyncGraphQueue({concurrency: 2});
      let active = 0;
      let maxActive = 0;
      const order = [];
      const resolvers = [];

      const makeTask = (id) => () => new Promise((resolve) => {
        active++;
        maxActive = Math.max(maxActive, active);
        order.push(`start:${id}`);
        resolvers.push(() => {
          active--;
          order.push(`end:${id}`);
          resolve(id);
        });
      });

      const p1 = queue.enqueue(makeTask('g1'));
      const p2 = queue.enqueue(makeTask('g2'));
      const p3 = queue.enqueue(makeTask('g3'));
      const p4 = queue.enqueue(makeTask('g4'), {priority: true});

      await Promise.resolve();
      expect(maxActive).toBe(2);
      expect(queue.getActiveCount()).toBe(2);
      expect(queue.getPendingCount()).toBe(2);

      // Finish first two; priority task g4 should start before g3
      resolvers.shift()();
      resolvers.shift()();
      await Promise.all([p1, p2]);
      await Promise.resolve();
      expect(order.slice(0, 5)).toEqual(['start:g1', 'start:g2', 'end:g1', 'end:g2', 'start:g4']);

      while(resolvers.length) {
        resolvers.shift()();
      }
      await Promise.all([p3, p4]);
      expect(maxActive).toBe(2);
    });

    it('cancels pending queued tasks cleanly without executing them', async() => {
      const queue = createAsyncGraphQueue({concurrency: 1});
      let releaseFirst;
      const firstStarted = vi.fn(() => new Promise((resolve) => {
        releaseFirst = resolve;
      }));
      const secondTask = vi.fn(() => Promise.resolve('second'));

      const p1 = queue.enqueue(firstStarted);
      const p2 = queue.enqueue(secondTask);
      await Promise.resolve();
      queue.cancel();

      expect(await p2).toBeUndefined();
      expect(secondTask).not.toHaveBeenCalled();
      releaseFirst('first');
      expect(await p1).toBe('first');
    });

    it('classifies empty/unsupported statsGraphError responses', () => {
      expect(isEmptyGraphError({_: 'statsGraphError', error: 'EMPTY'})).toBe(true);
      expect(isEmptyGraphError({_: 'statsGraphError', error: 'NOT_ENOUGH_DATA'})).toBe(true);
      expect(isEmptyGraphError({_: 'statsGraphError', error: ''})).toBe(true);
      expect(isEmptyGraphError({_: 'statsGraphError', error: 'FLOOD_WAIT_10'})).toBe(false);
    });

    it('orders known graphs and appends extra statsGraph entries without duplication', () => {
      const entries = getOrderedGraphEntries({
        languages_graph: {_: 'statsGraphAsync', token: 'a'},
        growth_graph: {_: 'statsGraph', json: {data: '{}'}},
        custom_graph: {_: 'statsGraphAsync', token: 'c'}
      }, 'broadcast');
      expect(entries.map((e) => e.key)).toEqual(['growth_graph', 'languages_graph', 'custom_graph']);
      expect(entries[1].percentage).toBe(true);
      expect(getGraphTitleKey('languages_graph', 'megagroup')).toBe('MembersLanguageChartTitle');
      expect(getGraphTitleKey('languages_graph', 'broadcast')).toBe('LanguagesChartTitle');
    });
  });

  describe('overview metric formatting', () => {
    it('formats positive and negative deltas with percentages', () => {
      expect(formatStatDelta({
        _: 'statsAbsValueAndPrev',
        current: 120,
        previous: 100
      })).toEqual({
        text: '+20 (+20%)',
        isNegative: false,
        diff: 20,
        pct: 20
      });

      expect(formatStatDelta({
        _: 'statsAbsValueAndPrev',
        current: 85,
        previous: 100
      })).toEqual({
        text: '-15 (-15%)',
        isNegative: true,
        diff: -15,
        pct: 15
      });

      expect(formatStatDelta({
        _: 'statsAbsValueAndPrev',
        current: 50,
        previous: 50
      })).toBeNull();
    });

    it('formats statsPercentValue as percentage + part / total breakdown', () => {
      expect(formatPercentMetric({
        _: 'statsPercentValue',
        part: 219,
        total: 552
      })).toEqual({
        text: '39.7%',
        description: '219 / 552'
      });
    });

    it('builds broadcast overview metrics and hides zero-only reactions/story metrics', () => {
      const metrics = buildOverviewMetrics({
        _: 'stats.broadcastStats',
        followers: {_: 'statsAbsValueAndPrev', current: 552, previous: 500},
        enabled_notifications: {_: 'statsPercentValue', part: 219, total: 552},
        views_per_post: {_: 'statsAbsValueAndPrev', current: 310, previous: 350},
        shares_per_post: {_: 'statsAbsValueAndPrev', current: 12, previous: 10},
        reactions_per_post: {_: 'statsAbsValueAndPrev', current: 0, previous: 0},
        views_per_story: {_: 'statsAbsValueAndPrev', current: 0, previous: 0},
        shares_per_story: {_: 'statsAbsValueAndPrev', current: 3, previous: 1},
        reactions_per_story: {_: 'statsAbsValueAndPrev', current: 0, previous: 0}
      });

      expect(metrics.map((m) => m.key)).toEqual([
        'followers',
        'enabled_notifications',
        'views_per_post',
        'shares_per_post',
        'shares_per_story'
      ]);
      expect(metrics[1]).toMatchObject({
        key: 'enabled_notifications',
        text: '39.7%',
        description: '219 / 552'
      });
      expect(metrics[2].delta.isNegative).toBe(true);
    });

    it('builds megagroup overview metrics and formats period ranges', () => {
      const metrics = buildOverviewMetrics({
        _: 'stats.megagroupStats',
        members: {_: 'statsAbsValueAndPrev', current: 420, previous: 400},
        messages: {_: 'statsAbsValueAndPrev', current: 1500, previous: 1200},
        viewers: {_: 'statsAbsValueAndPrev', current: 180, previous: 160},
        posters: {_: 'statsAbsValueAndPrev', current: 45, previous: 50}
      });
      expect(metrics.map((m) => m.key)).toEqual(['members', 'messages', 'viewers', 'posters']);
      expect(formatPeriod({_: 'statsDateRangeDays', min_date: 1704067200, max_date: 1706745600})).toContain('–');
      expect(formatPeriod(null)).toBe('');
    });
  });
});
