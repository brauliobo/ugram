import TAnimator from '@lib/tchart/animator';
import TAreas from '@lib/tchart/areas';
import TAxisX from '@lib/tchart/axisX';
import TAxisY from '@lib/tchart/axisY';
import TBars from '@lib/tchart/bars';
import TComposer from '@lib/tchart/composer';
import TFade from '@lib/tchart/fade';
import THandle from '@lib/tchart/handle';
import TLines from '@lib/tchart/lines';
import TSwitchers from '@lib/tchart/switchers';
import TTip from '@lib/tchart/tip';
import {getFormatter} from '@lib/tchart/utils';
import {getLabelDate, getLabelTime} from '@lib/tchart/format';
import {buildChartSettings} from '@lib/tchart/chart/constants';
import {createChartHandlers} from '@lib/tchart/chart/handlers';
import {rangeMethods} from '@lib/tchart/chart/range';
import {createToggleZoom, zoomMethods} from '@lib/tchart/chart/zoom';
import '@lib/tchart/chart.scss';

export default class TChart {
  static render(opts) {
    const wrapper = document.createElement('div');
    wrapper.className = 'tchart--wrapper';
    opts.container.appendChild(wrapper);
    opts.container = wrapper;
    const tChart = new TChart(opts);
    tChart.$wrapper = wrapper;
    return tChart;
  }

  constructor(opts) {
    Object.assign(this, createChartHandlers(this));
    this.toggleZoom = createToggleZoom(this);
    this.state = {};
    this.state.masterVisibility = 1;
    this.state.slaveVisibility = 0;
    this.specialZoomTransition = undefined;
    this.settings = buildChartSettings(opts);
    this.data = {
      caption: opts.data.title,
      detailsFunc: opts.data.x_on_zoom,
      hasDetail: !!opts.data.x_on_zoom,
      slave: opts.slave,
      yTickFormatter: opts.data.yTickFormatter,
      yTooltipFormatter: opts.data.yTooltipFormatter,
      yMinStep: opts.data.yMinStep,
      xTickFormatter: opts.data.xTickFormatter,
      xTooltipFormatter: opts.data.xTooltipFormatter,
      xRangeFormatter: opts.data.xRangeFormatter,
      strokeWidth: opts.data.strokeWidth || 'auto',
      hidden: opts.data.hidden || [],
      tooltipOnHover: !!opts.data.tooltipOnHover,
      forceLegend: opts.data.forceLegend,
      sideLegend: opts.data.sideLegend || false,
      pieZoomRange: opts.data.pieZoomRange || 7 * 86400 * 1000,
      pieLabelsPercentages: {
        outboard: opts.data.pieLabelsPercentages && opts.data.pieLabelsPercentages.outboard !== undefined ? opts.data.pieLabelsPercentages.outboard : 5,
        hoverOnly: opts.data.pieLabelsPercentages && opts.data.pieLabelsPercentages.hoverOnly !== undefined ? opts.data.pieLabelsPercentages.hoverOnly : 2
      },
      subchart: {
        show: opts.data.subchart && opts.data.subchart.show !== undefined ? opts.data.subchart.show : true,
        defaultZoom: opts.data.subchart && opts.data.subchart.defaultZoom
      },
      getLabelDate: opts.data.getLabelDate || getLabelDate,
      getLabelTime: opts.data.getLabelTime || getLabelTime
    };
    if(opts.data.y_scaled) {
      this.pairY = true;
    }
    this.graphStyle = 'line';
    const settings = this.settings;
    // transform data to more convenient format
    opts.data.columns.forEach((item) => {
      const id = item.shift();
      const tp = opts.data.types[id];
      if(tp === 'x') {
        this.data.x = item;
        this.state.xCount = item.length;
        this.state.x1 = item[(item.length * 0.75) << 0]; // initial zoom if no defaultZoom set
        this.state.x2 = item[item.length - 1];
        this.state.xg1 = item[0];
        this.state.xg2 = item[item.length - 1];
        this.state.xg1Ind = 0;
        this.state.xg2Ind = item.length - 1;
        this.state.xMainMin = item[0];
        this.state.xMainMax = item[this.state.xg2Ind];
        this.state.xgMin = item[0];
        this.state.xgMax = item[this.state.xg2Ind];
        const defaultZoom = this.getDefaultZoom({
          x1: this.state.x1,
          x2: this.state.x2,
          xg1: this.state.xg1,
          xg2: this.state.xg2,
          default: this.data.subchart.defaultZoom
        });
        this.state.x1 = defaultZoom.x1;
        this.state.x2 = defaultZoom.x2;
        this.data.mainPeriodLen = this.data.x[1] - this.data.x[0];
        this.data.detailPeriodLen = this.data.mainPeriodLen; // first detail upload would set correct value
        this.data.dates = [];
        this.data.datesShort = [];
        this.data.datesRange = [];
        const xTooltipFormatter = getFormatter('xTooltipFormatter', this.data, 0);
        const xTickFormatter = getFormatter('xTickFormatter', this.data, 0);
        const xRangeFormatter = this.data.subchart.show ? getFormatter('xRangeFormatter', this.data, 0) : undefined;
        let maxXTickLength = 0;
        item.forEach((item, ind) => {
          this.data.dates[ind] = xTooltipFormatter(item, false);
          this.data.datesShort[ind] = xTickFormatter(item, false);
          if(xRangeFormatter) {
            this.data.datesRange[ind] = xRangeFormatter(item, false);
          }
          if(this.data.datesShort[ind].length > maxXTickLength) {
            maxXTickLength = this.data.datesShort[ind].length;
          }
        });
        this.data.maxXTickLength = maxXTickLength;
      } else {
        this.data.ys = this.data.ys || [];
        this.data.yIds = this.data.yIds || {};
        const color = opts.data.colors[id];
        this.data.ys.push({
          colors_d: [color, color, color],
          colors_n: [color, color, color],
          label: opts.data.names[id],
          y: item,
          tp: tp,
          id: id
        });
        const yind = this.data.ys.length - 1;
        const isVisible = this.data.hidden.indexOf(id) === -1;
        this.data.yIds[id] = yind;
        this.state[`e_${yind}`] = isVisible;
        this.state[`o_${yind}`] = isVisible ? 1 : 0;
        this.state[`om_${yind}`] = isVisible ? 1 : 0;
        this.state[`pieInd_${yind}`] = 0;
        this.state[`f_${yind}`] = 1;
        this.graphStyle = tp;
      }
    });
    this.state.activeColumnsCount = this.data.ys.length;
    this.updateSpeed();
    if(this.graphStyle === 'area') {
      settings.Y_AXIS_RANGE = 4.06;
      this.data.hasDetail = true;
    }
    // reduce global range to exclude data gaps
    const reducedRange = this.reduceGlobalRange({});
    if(reducedRange.isReduced) {
      this.state.x1 = reducedRange.x1;
      this.state.x2 = reducedRange.x2;
      this.state.xg1 = reducedRange.xg1;
      this.state.xg2 = reducedRange.xg2;
      this.state.xg1Ind = reducedRange.xg1Ind;
      this.state.xg2Ind = reducedRange.xg2Ind;
    }
    this.createDOM(opts.container);
    this._onDarkMode = () => {
      this.setDarkMode(!this.darkMode);
    };
    this._onHideTips = (e) => {
      e.detail.except !== this && this.tip.toggle(false);
    };
    window.addEventListener('resize', this.onResize);
    document.addEventListener('darkmode', this._onDarkMode, false);
    document.addEventListener('chart-hide-tips', this._onHideTips, false);
    this.opts = opts;
    this.onResize();
    this.darkMode && this.setDarkMode(this.darkMode);
    // detect dpi changes
    this._dpiQueries = [
      '(-webkit-min-device-pixel-ratio: 1), (min-resolution: 96dpi)',
      '(-webkit-min-device-pixel-ratio: 1.5), (min-resolution: 144dpi)',
      '(-webkit-min-device-pixel-ratio: 2), (min-resolution: 192dpi)',
      '(-webkit-min-device-pixel-ratio: 3), (min-resolution: 288dpi)'
    ].map((query) => {
      const mq = window.matchMedia && window.matchMedia(query);
      if(!mq) return null;
      if(mq.addEventListener) {
        mq.addEventListener('change', this.onResize);
      } else if(mq.addListener) {
        mq.addListener(this.onResize);
      }
      return mq;
    }).filter(Boolean);
  }

  get darkMode() {
    return this.settings.darkMode;
  }

  setDarkMode(enabled, colors) {
    this.settings.darkMode = enabled;
    if(colors) {
      this.settings.COLORS = colors;
    }
    this.graph.setDarkMode(enabled);
    this.axisY.setDarkMode(enabled);
    this.fade.setDarkMode(enabled);
    this.axisX.setDarkMode(enabled);
    this.mini.setDarkMode(enabled);
    this.handle.setDarkMode(enabled);
    this.tip.setDarkMode(enabled);
    this.switchers.setDarkMode(enabled);
    this.composer.setDarkMode(enabled);
    if(this.slaveChart) {
      this.slaveChart.setDarkMode(enabled, colors);
    }
  }

  destroy() {
    if(this._destroyed) return;
    this._destroyed = true;
    clearTimeout(this.switcherLeaveTimeout);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('darkmode', this._onDarkMode, false);
    document.removeEventListener('chart-hide-tips', this._onHideTips, false);
    if(this._dpiQueries) {
      this._dpiQueries.forEach((mq) => {
        if(mq.removeEventListener) {
          mq.removeEventListener('change', this.onResize);
        } else if(mq.removeListener) {
          mq.removeListener(this.onResize);
        }
      });
      this._dpiQueries = [];
    }
    if(this.animator?.animFrame) {
      cancelAnimationFrame(this.animator.animFrame);
      delete this.animator.animFrame;
    }
    this.handle?.drag?.destroy?.();
    this.tip?.drag?.destroy?.();
    this.tip?.abortDetailCallbacks?.();
    if(this.slaveChart) {
      this.slaveChart.destroy();
      this.slaveChart = null;
    }
    this.$wrapper?.remove?.();
  }

  createDOM(container) {
    const settings = this.settings;
    this.$el = document.createElement('div');
    this.$el.className = 'tchart';
    if(!this.data.subchart.show) {
      this.$el.classList.add('tchart__no-subchart');
    }
    if(this.data.slave) {
      this.$el.classList.add('tchart__slave');
    }
    this.$h1 = document.createElement('h1');
    this.$h1.className = 'tchart--header';
    this.$h1.textContent = this.data.caption;
    this.$el.appendChild(this.$h1);
    this.$zoom = document.createElement('div');
    this.$zoom.className = 'tchart--zoom';
    this.$el.appendChild(this.$zoom);
    const $zoomIcon = document.createElement('div');
    $zoomIcon.className = 'tchart--zoom-icon';
    this.$zoom.appendChild($zoomIcon);
    const $zoomText = document.createElement('span');
    $zoomText.textContent = this.settings.ZOOM_TEXT;
    this.$zoom.appendChild($zoomText);
    this.$zoom.addEventListener('click', () => {
      this.toggleZoom(false);
    });
    this.$graph = document.createElement('div');
    this.$graph.className = 'tchart--graph';
    this.$el.appendChild(this.$graph);
    this.$switchers = document.createElement('div');
    this.$switchers.className = 'tchart--switchers';
    this.data.sideLegend && this.$switchers.classList.add('tchart--switchers__side-legend');
    this.$el.appendChild(this.$switchers);
    container.appendChild(this.$el);
    const rangeGraph = this.getYMinMax(this.state.x1, this.state.x2, false, true);
    const rangeMini = this.getYMinMax(this.state.xg1, this.state.xg2, true);
    if(this.pairY) {
      for(let i = 0; i < this.data.ys.length; i++) {
        this.state[`y1_${i}`] = rangeGraph.min[i];
        this.state[`y2_${i}`] = rangeGraph.max[i];
        this.state[`y1m_${i}`] = rangeMini.min[i];
        this.state[`y2m_${i}`] = rangeMini.max[i];
      }
    } else {
      this.state['y1'] = rangeGraph.min;
      this.state['y2'] = rangeGraph.max;
      this.state['y1m'] = rangeMini.min;
      this.state['y2m'] = rangeMini.max;
    }
    this.composer = new TComposer({
      $parent: this.$graph,
      settings: settings,
      chart: this,
      state: this.state,
      data: this.data,
      graphStyle: this.graphStyle
    });
    this.animator = new TAnimator({
      state: this.state,
      composer: this.composer
    });
    const graphStyle = {
      line: TLines,
      step: TLines,
      bar: TBars,
      area: TAreas
    };
    const objs = [
      ['graph', graphStyle[this.graphStyle], this.$graph],
      ['axisX', TAxisX, this.$graph],
      ['fade', TFade, this.$graph],
      ['axisY', TAxisY, this.$graph],
      ['tip', TTip, this.$graph, {
        onClick: this.toggleZoom
      }],
      ['mini', graphStyle[this.graphStyle], this.$graph, {
        mini: true
      }],
      ['handle', THandle, this.$graph, {
        cb: this.onHandleMove
      }],
      ['switchers', TSwitchers, this.$switchers, {
        onClick: this.onSwitcherChange,
        onLongTap: this.onSwitcherChange,
        onEnter: this.onSwitcherEnter,
        onLeave: this.onSwitcherLeave
      }]
    ];
    objs.forEach((obj) => {
      const options = {
        animator: this.animator,
        $canvas: this.composer.$canvas,
        ctx: this.composer.ctx,
        graphStyle: this.graphStyle,
        chart: this,
        pairY: this.pairY,
        state: this.state,
        data: this.data,
        $parent: obj[2],
        settings: settings,
        additional: obj[3] || {}
      };
      this[obj[0]] = new obj[1](options);
      this[obj[0]].id = obj[0];
    });
  }
}

Object.assign(TChart.prototype, rangeMethods, zoomMethods);
