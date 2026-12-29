import {triggerEvent} from '@lib/tchart/utils';
import {pushXRangeAnimationProps, pushYRangeAnimationProps} from '@lib/tchart/chart/range';

function pushSwitcherHighlightProps(props, chart, getFadeEnd, getPieEnd) {
  for(let i = 0; i < chart.data.ys.length; i++) {
    props.push({
      prop: `f_${i}`,
      state: chart.state,
      end: getFadeEnd(i),
      duration: 300,
      tween: 'exp',
      speed: 0.15,
      group: {top: true, bottom: true}
    });
    props.push({
      prop: `pieInd_${i}`,
      state: chart.state,
      end: getPieEnd(i),
      duration: 300,
      tween: 'exp',
      speed: 0.15,
      group: {top: true, bottom: true}
    });
  }
}

export function createChartHandlers(chart) {
  return {
    onResize: () => {
      const dpi = Math.min(window.devicePixelRatio || 1, 2);
      const currentRect = chart.$graph.getBoundingClientRect();
      if(chart.ww === window.innerWidth && chart._gw === currentRect.width && dpi === chart.settings.dpi) {
        return;
      }
      chart.settings.dpi = dpi;
      chart.ww = window.innerWidth;
      chart._gw = currentRect.width;
      if(chart.data.sideLegend) {
        chart.$switchers.classList.remove('tchart--switchers__no-space');
        const graphWidthData = chart.getGraphWidth(true);
        // if no space for legend - skip sideLegend option
        if(graphWidthData.hasSpaceForLegend) {
          chart.$graph.style.width = graphWidthData.width + 'px';
        } else {
          chart.$switchers.classList.add('tchart--switchers__no-space');
          chart.$graph.style.width = graphWidthData.width + 'px';
        }
      }
      const rectGraph = chart.$graph.getBoundingClientRect();
      const s = chart.settings;
      const graphHeight = rectGraph.height - s.DATES_HEIGHT - s.MINI_GRAPH_HEIGHT - s.MINI_GRAPH_TOP - s.MINI_GRAPH_BOTTOM;
      chart.state.dims = {
        composer: {
          w: rectGraph.width,
          h: rectGraph.height,
          l: 0,
          t: 0
        },
        graph: {
          w: rectGraph.width,
          h: graphHeight,
          l: 0,
          t: s.DATES_HEIGHT
        },
        axisYLeft: {
          w: s.Y_LABELS_WIDTH,
          h: graphHeight,
          l: s.PADD[3],
          t: s.DATES_HEIGHT
        },
        axisYRight: {
          w: s.Y_LABELS_WIDTH,
          h: graphHeight,
          l: rectGraph.width - s.PADD[1] - s.Y_LABELS_WIDTH,
          t: s.DATES_HEIGHT
        },
        axisYLines: {
          w: rectGraph.width - s.PADD[1] - s.PADD[3],
          h: graphHeight,
          l: s.PADD[3],
          t: s.DATES_HEIGHT
        },
        fadeTop: {
          w: rectGraph.width,
          h: s.FADE_HEIGHT,
          l: 0,
          t: s.DATES_HEIGHT
        },
        fadeBottom: {
          w: rectGraph.width,
          h: s.FADE_HEIGHT,
          l: 0,
          t: s.DATES_HEIGHT + graphHeight - s.FADE_HEIGHT
        },
        axisX: {
          w: rectGraph.width,
          h: s.X_LABELS_HEIGHT,
          l: 0,
          t: s.DATES_HEIGHT + graphHeight - s.X_LABELS_HEIGHT
        },
        dates: {
          w: s.DATES_WIDTH,
          h: s.DATES_HEIGHT,
          l: chart.opts.settings.DATES_SIDE === 'right' ? rectGraph.width - s.DATES_WIDTH - s.PADD[1] : s.PADD[1],
          t: 0
        },
        mini: {
          w: rectGraph.width - s.PADD[1] - s.PADD[3],
          h: s.MINI_GRAPH_HEIGHT,
          l: s.PADD[3],
          t: s.DATES_HEIGHT + graphHeight + s.MINI_GRAPH_TOP
        },
        handle: {
          w: rectGraph.width - s.PADD[1] - s.PADD[3],
          h: s.MINI_GRAPH_HEIGHT + 2,
          l: s.PADD[3],
          t: s.DATES_HEIGHT + graphHeight + s.MINI_GRAPH_TOP - 1
        },
        tip: {
          w: rectGraph.width,
          h: graphHeight,
          l: 0,
          t: s.DATES_HEIGHT
        }
      };
      chart.graph.onResize();
      chart.axisY.onResize();
      chart.fade.onResize();
      chart.axisX.onResize();
      chart.mini.onResize();
      chart.handle.onResize();
      chart.tip.onResize();
      chart.composer.onResize();
    },

    onHandleMove: (x1, x2, tp, firstMove) => {
      // snap to days behaviour
      let isMagnet = chart.state.zoomMode;
      chart.updateSpeed();
      isMagnet = false; // due to range reducers on detail data gaps
      if(isMagnet) {
        const periodLen = chart.data.mainPeriodLen;
        x1 = Math.round(x1 / periodLen) * periodLen;
        x2 = Math.round(x2 / periodLen) * periodLen;
        x1 = Math.min(Math.max(x1, chart.state.xg1), chart.state.xg2 - periodLen);
        x2 = Math.min(Math.max(x2, chart.state.xg1 + periodLen), chart.state.xg2);
        if(x2 <= x1) {
          x2 = x1 + periodLen;
        }
        const x1AnimItem = chart.animator.get('x1');
        const x2AnimItem = chart.animator.get('x2');
        const x1End = x1AnimItem ? x1AnimItem.end : chart.state['x1'];
        const x2End = x2AnimItem ? x2AnimItem.end : chart.state['x2'];
        if(x1 === x1End && x2 === x2End) {
          return;
        }
      }
      const props = [];
      const range = chart.getYMinMax(x1, x2, false, true);
      chart.axisX.setAnimation(isMagnet || tp !== 'both');
      chart.axisY.setAnimation(true);
      chart.axisY.setForceUpdate(false);
      firstMove && triggerEvent('chart-hide-tips', {
        except: null
      });
      pushXRangeAnimationProps(props, chart.state, {x1, x2}, {
        duration: isMagnet ? 250 : 0,
        fixed: true
      });
      for(let i = 0; i < chart.data.ys.length; i++) {
        if(chart.graphStyle === 'line' || chart.graphStyle === 'step') {
          props.push({
            prop: chart.pairY ? `y1_${i}` : 'y1',
            state: chart.state,
            end: chart.pairY ? range.min[i] : range.min,
            duration: 500,
            fixed: true,
            tween: 'exp',
            speed: 0.25,
            group: {
              top: true
            }
          });
        }
        if(chart.graphStyle !== 'area') {
          props.push({
            prop: chart.pairY ? `y2_${i}` : 'y2',
            state: chart.state,
            end: chart.pairY ? range.max[i] : range.max,
            duration: 500,
            fixed: true,
            tween: 'exp',
            speed: 0.25,
            group: {
              top: true
            }
          });
        }
      }
      chart.animator.add(props);
    },

    onSwitcherEnter: (ind) => {
      clearTimeout(chart.switcherLeaveTimeout);
      const props = [];
      pushSwitcherHighlightProps(props, chart, (i) => ind === i ? 1 : 0, (i) => ind === i ? 1 : 0);
      chart.animator.add(props);
    },

    onSwitcherLeave: () => {
      clearTimeout(chart.switcherLeaveTimeout);
      chart.switcherLeaveTimeout = window.setTimeout(() => {
        const props = [];
        pushSwitcherHighlightProps(props, chart, () => 1, () => 0);
        chart.animator.add(props);
      }, 300);
    },

    onSwitcherChange: (enabled, ind) => {
      let rangeGraph, rangeMini, i;
      const props = [], e = [], prevE = [];
      let isCurrent, longTap, isAllOffExceptCurrent;
      chart.updateSpeed();
      if(typeof (enabled) !== 'boolean') {
        longTap = true;
        ind = enabled;
        isAllOffExceptCurrent = true;
        for(i = 0; i < chart.data.ys.length; i++) {
          isAllOffExceptCurrent = isAllOffExceptCurrent && (i === ind ? chart.state[`e_${i}`] : !chart.state[`e_${i}`]);
        }
      }
      let maxYSize = 0;
      for(i = 0; i < chart.data.ys.length; i++) {
        isCurrent = i === ind;
        prevE[i] = chart.state[`e_${i}`];
        if(longTap) {
          chart.state[`e_${i}`] = isCurrent;
        } else if(isCurrent) {
          chart.state[`e_${i}`] = !!enabled;
        }
        if(isAllOffExceptCurrent && longTap) {
          chart.state[`e_${i}`] = true;
        }
        e[i] = chart.state[`e_${i}`];
        if(e[i]) {
          maxYSize = Math.max(maxYSize, chart.data.ys[i].y.length);
        }
      }
      // reduce global range to exclude data gaps
      const reducedRange = chart.reduceGlobalRange({});
      if(reducedRange.isReduced) {
        pushXRangeAnimationProps(props, chart.state, reducedRange, {duration: 333});
        chart.state.xg1Ind = reducedRange.xg1Ind;
        chart.state.xg2Ind = reducedRange.xg2Ind;
        rangeGraph = chart.getYMinMax(reducedRange.x1, reducedRange.x2, false, true);
        rangeMini = chart.getYMinMax(reducedRange.xg1, reducedRange.xg2, true);
      } else {
        rangeGraph = chart.getYMinMax(chart.state.x1, chart.state.x2, false, true);
        rangeMini = chart.getYMinMax(chart.state.xg1, chart.state.xg2, true);
      }
      triggerEvent('chart-hide-tips', {
        except: null
      });
      chart.axisY.setForceUpdate(true);
      chart.axisY.setAnimation(true);
      chart.state.activeColumnsCount = 0;
      for(i = 0; i < e.length; i++) {
        e[i] && chart.state.activeColumnsCount++;
        if(prevE[i] !== e[i]) {
          props.push({
            prop: `o_${i}`,
            state: chart.state,
            end: e[i] ? 1 : 0,
            duration: 300,
            group: {
              top: true
            }
          });
          props.push({
            prop: `om_${i}`,
            state: chart.state,
            end: e[i] ? 1 : 0,
            duration: chart.graphStyle === 'line' || chart.graphStyle === 'step' ? 166 : 300,
            delay: e[i] && chart.graphStyle === 'line' || chart.graphStyle === 'step' ? 200 : 0,
            tween: 'linear',
            group: {
              bottom: true
            }
          });
        }
      }
      pushYRangeAnimationProps(props, chart, rangeGraph, {
        duration: chart.pairY ? 0 : 333
      });
      pushYRangeAnimationProps(props, chart, rangeMini, {
        isMini: true,
        duration: chart.pairY ? 0 : 316
      });
      chart.state['y1m_hidd'] = chart.state.y1m;
      chart.state['y2m_hidd'] = chart.state.y2m;
      chart.state['y1m_show'] = rangeMini.min;
      chart.state['y2m_show'] = rangeMini.max;
      chart.switchers.render(e);
      chart.animator.add(props);
    }
  };
}
