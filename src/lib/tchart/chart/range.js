import {getXIndex, roundRange} from '@lib/tchart/utils';

export function pushXRangeAnimationProps(props, state, values, {duration, delay = 0, fixed = false}) {
  const keys = ['x1', 'x2', 'xg1', 'xg2'];
  for(const key of keys) {
    if(values[key] === undefined) {
      continue;
    }
    const item = {
      prop: key,
      state,
      end: values[key],
      duration,
      group: {
        top: true,
        bottom: true
      }
    };
    if(delay) {
      item.delay = delay;
    }
    if(fixed) {
      item.fixed = true;
    }
    props.push(item);
  }
}

export function pushYRangeAnimationProps(props, chart, range, {isMini = false, duration, delay = 0, fixed = false, tween, speed}) {
  const count = chart.pairY ? chart.data.ys.length : 1;
  const group = isMini ? {bottom: true} : {top: true};
  const y1Prefix = isMini ? 'y1m' : 'y1';
  const y2Prefix = isMini ? 'y2m' : 'y2';
  for(let i = 0; i < count; i++) {
    const base = {
      state: chart.state,
      duration,
      group
    };
    if(delay) base.delay = delay;
    if(fixed) base.fixed = true;
    if(tween) base.tween = tween;
    if(speed !== undefined) base.speed = speed;
    if(chart.graphStyle === 'line' || chart.graphStyle === 'step') {
      props.push(Object.assign({}, base, {
        prop: chart.pairY ? `${y1Prefix}_${i}` : y1Prefix,
        end: chart.pairY ? range.min[i] : range.min
      }));
    }
    if(chart.graphStyle !== 'area') {
      props.push(Object.assign({}, base, {
        prop: chart.pairY ? `${y2Prefix}_${i}` : y2Prefix,
        end: chart.pairY ? range.max[i] : range.max
      }));
    }
  }
}

export const rangeMethods = {
  reduceGlobalRange(params) {
    let x1 = params.x1 === undefined ? this.state.x1 : params.x1;
    let x2 = params.x2 === undefined ? this.state.x2 : params.x2;
    const xg1Orig = params.xg1 === undefined ? this.state.xg1 : params.xg1;
    const xg2Orig = params.xg2 === undefined ? this.state.xg2 : params.xg2;
    const x = params.useSaved ? this.data.saved.x : this.data.x;
    const xg1Ind = Math.floor(getXIndex(x, this.state.xgMin));
    const xg2Ind = Math.ceil(getXIndex(x, this.state.xgMax));
    let minXInd = xg2Ind;
    let maxXInd = xg1Ind;
    let shift = this.state.zoomMode ? (this.graphStyle === 'bar' || this.graphStyle === 'step' ? 1 : 2) : 0;
    if(this.graphStyle === 'area') {
      shift = 0; // has no details insertion
    }
    this.data.ys.forEach((item, ind) => {
      const y = params.useSaved ? this.data.saved.y[ind] : item.y;
      if(this.state[`e_${ind}`]) {
        for(let i = xg1Ind; i <= xg2Ind - shift; ++i) {
          const v = y[i];
          if(v !== undefined) {
            minXInd = Math.min(minXInd, i);
            maxXInd = Math.max(maxXInd, i);
          }
        }
      }
    });
    if((maxXInd + shift) === xg2Ind) {
      maxXInd = xg2Ind - Math.max(shift - 1, 0);
    }
    if(minXInd >= maxXInd) {
      return {
        isReduced: false
      };
    }
    const xg1 = x[minXInd];
    const xg2 = x[maxXInd];
    if(xg1Orig === xg1 && xg2Orig === xg2) {
      return {
        isReduced: false
      };
    }
    if(x2 > xg2) {
      x1 = xg2 - (x2 - x1);
      x2 = xg2;
      if(x1 < xg1) {
        x1 = xg1;
      }
    } else if(x1 < xg1) {
      x2 = xg1 + (x2 - x1);
      x1 = xg1;
      if(x2 > xg2) {
        x2 = xg2;
      }
    }
    return {
      isReduced: true,
      x1: x1,
      x2: x2,
      xg1: xg1,
      xg2: xg2,
      xg1Ind: minXInd,
      xg2Ind: maxXInd
    };
  },

  getDefaultZoom(params) {
    if(!params.default) {
      return {
        x1: params.x1,
        x2: params.x2
      };
    }
    const res = {};
    res.x1 = params.default[0];
    res.x2 = params.default[1];
    res.x1 = Math.max(res.x1, params.xg1);
    res.x2 = Math.min(res.x2, params.xg2);
    if(res.x1 >= res.x2) {
      res.x1 = params.xg1;
      res.x2 = params.xg2;
    }
    return res;
  },

  updateSpeed(speed) {
    const points = this.state.activeColumnsCount * this.state.xCount * Math.pow((this.state.x2 - this.state.x1) / (this.state.xMainMax - this.state.xMainMin), 0.5);
    const periods = (this.state.deviceSpeed * points / 16.66 << 0);
    let k = Math.max(1 - 0.25 * periods, 0);
    k = Math.pow(k, 0.85);
    if(this.state.deviceSpeed === undefined) {
      speed = 1;
    }
    speed = 1;
    this.state.speed = speed === undefined ? k : speed;
    return this.state.speed;
  },

  getYMinMax(x1, x2, isMini, fitTo, useSaved) {
    if(this.graphStyle === 'area') {
      return {
        min: 0,
        max: 102
      };
    }
    const graphAreaWidth = this.state.dims ? this.state.dims.graph.w : this.getGraphWidth(this.data.sideLegend).width;
    let yMin = Number.MAX_VALUE;
    let yMax = -Number.MAX_VALUE;
    const datePerPixel = (x2 - x1) / graphAreaWidth;
    let start = getXIndex(useSaved ? this.data.saved.x : this.data.x, x1 - datePerPixel * this.settings.PADD[3]);
    let end = getXIndex(useSaved ? this.data.saved.x : this.data.x, x2 + datePerPixel * this.settings.PADD[1]);
    const yMinStep = this.data.yMinStep || 1;
    const resMin = [];
    const resMax = [];
    const settings = this.settings;
    const state = this.state;
    let prevRange;
    let yFirst;
    let yLast;
    if(!useSaved && this.state.zoomMode) { // not backing up from zoom mode
      start = Math.max(start, this.state.detailInd1);
      end = Math.min(end, this.state.detailInd2);
    } else {
      start = Math.max(start, 0);
      end = Math.min(end, this.data.x.length - 1);
    }
    const floorStart = Math.floor(start);
    const ceilStart = Math.ceil(start);
    const floorEnd = Math.floor(end);
    const ceilEnd = Math.ceil(end);
    const proceedMinMax = (yMin, yMax, ind, refRange) => {
      let range;
      if(yMin === Number.MAX_VALUE) {
        if(isMini) {
          if(ind === undefined) {
            yMin = state.y1m;
            yMax = state.y2m;
          } else {
            yMin = state[`y1m_${ind}`];
            yMax = state[`y2m_${ind}`];
          }
        } else {
          if(ind === undefined) {
            yMin = state.y1;
            yMax = state.y2;
          } else {
            yMin = state[`y1_${ind}`];
            yMax = state[`y2_${ind}`];
          }
        }
      } else {
        if(this.graphStyle === 'bar') {
          yMin = 0;
        }
        yMin = Math.floor(yMin);
        yMax = Math.ceil(yMax);
        if(fitTo) {
          range = roundRange(yMin, yMax, settings.Y_AXIS_RANGE, refRange);
          yMin = range.yMin;
          yMax = range.yMax;
          if(Math.abs(yMin - yMax) < settings.Y_AXIS_RANGE * yMinStep) {
            yMax = yMin + Math.floor(settings.Y_AXIS_RANGE * yMinStep);
          }
        }
      }
      if(Math.abs(yMin - yMax) < 0.1) {
        yMax++;
      }
      return {
        min: yMin,
        max: yMax,
        range: range
      };
    };
    if(this.graphStyle === 'line' || this.graphStyle === 'step') {
      this.data.ys.forEach((item, ind) => {
        const y = useSaved ? this.data.saved.y[ind] : item.y;
        const startIndex = this.graphStyle === 'step' ? floorStart : ceilStart;
        const endIndex = this.graphStyle === 'step' ? ceilEnd : floorEnd;
        if(state[`e_${ind}`] || (ind === 0 && this.pairY)) {
          let v;
          for(let i = startIndex; i <= endIndex; i++) {
            v = y[i];
            if(v === undefined) {
              continue;
            }
            if(v < yMin) yMin = v;
            if(v > yMax) yMax = v;
          }
          if(this.graphStyle === 'line') {
            if(y[floorStart] !== undefined && y[ceilStart] !== undefined) {
              yFirst = y[floorStart] + (start - floorStart) * (y[ceilStart] - y[floorStart]);
              if(yFirst < yMin) yMin = yFirst;
              if(yFirst > yMax) yMax = yFirst;
            }
            if(y[floorEnd] !== undefined && y[ceilEnd] !== undefined) {
              yLast = y[floorEnd] + (end - floorEnd) * (y[ceilEnd] - y[floorEnd]);
              if(yLast < yMin) yMin = yLast;
              if(yLast > yMax) yMax = yLast;
            }
          }
        }
        if(this.pairY) {
          const tunedY = proceedMinMax(yMin, yMax, ind, prevRange);
          resMin[ind] = tunedY.min;
          resMax[ind] = tunedY.max;
          yMin = Number.MAX_VALUE;
          yMax = -Number.MAX_VALUE;
        }
      });
    }
    if(this.graphStyle === 'bar') {
      const visibleCols = [];
      for(let j = 0; j < this.data.ys.length; j++) {
        if(state[`e_${j}`]) {
          visibleCols.push(j);
        }
      }
      const colsLen = visibleCols.length;
      for(let i = floorStart; i <= ceilEnd; i++) {
        let yCur = 0;
        for(let j = 0; j < colsLen; j++) {
          yCur += (useSaved ? this.data.saved.y[visibleCols[j]][i] : this.data.ys[visibleCols[j]].y[i]) || 0;
        }
        if(yCur > yMax) yMax = yCur;
      }
      yMin = 0;
    }
    if(this.pairY) {
      if(isNaN(resMin[0])) resMin[0] = resMin[1];
      if(isNaN(resMin[1])) resMin[1] = resMin[0];
      if(isNaN(resMax[0])) resMax[0] = resMax[1];
      if(isNaN(resMax[1])) resMax[1] = resMax[0];
      return {
        min: resMin,
        max: resMax
      };
    }
    const tunedY = proceedMinMax(yMin, yMax);
    return {
      min: tunedY.min,
      max: tunedY.max
    };
  },

  getGraphWidth(hasLegend) {
    const rectEl = this.$el.getBoundingClientRect();
    if(hasLegend) {
      const rectLegend = this.$switchers.getBoundingClientRect();
      if((rectEl.width - rectLegend.width) >= 500) {
        return {
          hasSpaceForLegend: true,
          width: Math.max(rectEl.width - rectLegend.width, 1)
        };
      }
      return {
        hasSpaceForLegend: false,
        width: rectEl.width
      };
    }
    return {
      width: rectEl.width
    };
  }
};
