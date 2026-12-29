import {getFormatter, getXIndex} from '@lib/tchart/utils';
import {pushXRangeAnimationProps, pushYRangeAnimationProps} from '@lib/tchart/chart/range';

export function createToggleZoom(chart) {
  return (enabled, dt, data) => {
    if(data && chart.specialZoomTransition === undefined) {
      if(data.columns.length !== chart.data.ys.length + 1) {
        chart.specialZoomTransition = true;
      }
      if(!chart.specialZoomTransition) {
        data.columns.forEach((item) => {
          const id = item[0];
          const tp = data.types[id];
          const label = data.names[id];
          const ind = chart.data.yIds[id];
          if(ind !== undefined) {
            const tpOrig = chart.data.ys[ind].tp;
            const labelOrig = chart.data.ys[ind].label;
            if(tpOrig !== tp || labelOrig !== label) {
              chart.specialZoomTransition = true;
            }
          } else if(id !== 'x') {
            chart.specialZoomTransition = true;
          }
        });
      }
      if(chart.specialZoomTransition === undefined) {
        chart.specialZoomTransition = false;
      }
    }
    if(chart.specialZoomTransition) {
      chart.data.master = true;
      chart.$el.classList.add('tchart__master');
      if(!chart.slaveChart) {
        const clonedData = JSON.parse(JSON.stringify(data));
        clonedData.yTickFormatter = data.yTickFormatter;
        clonedData.yTooltipFormatter = data.yTooltipFormatter;
        clonedData.xTickFormatter = data.xTickFormatter;
        clonedData.xTooltipFormatter = data.xTooltipFormatter;
        clonedData.xRangeFormatter = data.xRangeFormatter;
        clonedData.sideLegend = chart.data.sideLegend;
        clonedData.getLabelDate = chart.data.getLabelDate;
        clonedData.getLabelTime = chart.data.getLabelTime;
        const ChartCtor = chart.constructor;
        chart.slaveChart = new ChartCtor({
          container: chart.opts.container,
          slave: true,
          data: clonedData
        });
        chart.slaveChart.setDarkMode(chart.darkMode);
      }
    }
    if(data && !data.details) {
      data.details = {
        y: [],
        names: []
      };
      data.columns.forEach((item) => {
        const id = item.shift();
        const tp = data.types[id];
        const label = data.names[id];
        if(tp === 'x') {
          data.details.x = item;
        } else if(chart.specialZoomTransition) {
          data.details.y.push(item);
          data.details.names.push(label);
        } else {
          data.details.y[chart.data.yIds[id]] = item;
        }
      });
    }
    if(data) {
      data.subchart = {
        show: data.subchart && data.subchart.show !== undefined ? data.subchart.show : true,
        defaultZoom: data.subchart && data.subchart.defaultZoom
      };
      data.details.subchart = data.subchart;
      data.details.hidden = data.hidden || [];
    }
    if(chart.specialZoomTransition) {
      chart.toggleZoomSpecial(enabled, dt, data && data.details);
      return;
    }
    const details = data && data.details;
    const props = [];
    let x1, x2, xg1, xg2;
    if(chart.state.zoomMode === enabled) {
      return;
    }
    if(enabled) {
      chart.state.zoomMode = true;
      chart.state.zoomDir = 1;
      chart.$h1.classList.add('tchart--header__hidden');
      chart.$zoom.classList.add('tchart--zoom__visible');
      chart.zoomEnterSpeed = chart.updateSpeed();
      if(data) {
        chart.data.details = {
          yTickFormatter: data.yTickFormatter,
          yTooltipFormatter: data.yTooltipFormatter,
          xTickFormatter: data.xTickFormatter,
          xTooltipFormatter: data.xTooltipFormatter,
          xRangeFormatter: data.xRangeFormatter,
          subchart: data.subchart,
          hidden: data.hidden || []
        };
      }
      if(!chart.hasSavedData) {
        chart.data.saved = {};
        chart.data.saved.x = chart.data.x.slice();
        chart.data.saved.dates = chart.data.dates.slice();
        chart.data.saved.datesShort = chart.data.datesShort.slice();
        chart.data.saved.datesRange = chart.data.datesRange.slice();
        chart.data.saved.y = [];
        for(let j = 0; j < chart.data.ys.length; j++) {
          chart.data.saved.y[j] = chart.data.ys[j].y.slice();
        }
        chart.hasSavedData = true;
      }
      if(chart.data.details && chart.data.details.subchart) {
        if(!chart.data.details.subchart.show) {
          chart.$el.classList.add('tchart__no-subchart');
        } else {
          chart.$el.classList.remove('tchart__no-subchart');
        }
      }
      chart.state.zoomSaved = {
        x1: chart.state.x1,
        x2: chart.state.x2,
        xg1: chart.state.xg1,
        xg2: chart.state.xg2,
        xgMin: chart.state.xgMin,
        xgMax: chart.state.xgMax
      };
      const periodLen = chart.data.mainPeriodLen;
      x1 = dt;
      x2 = dt + periodLen;
      if(chart.data.details) {
        const defaultZoom = chart.getDefaultZoom({
          x1: x1,
          x2: x2,
          xg1: details.x[0],
          xg2: details.x[details.x.length - 1],
          default: chart.data.details.subchart.defaultZoom
        });
        x1 = defaultZoom.x1;
        x2 = defaultZoom.x2;
      }
      if(chart.graphStyle !== 'area') {
        chart.data.detailPeriodLen = details.x[1] - details.x[0];
        xg1 = details.x[0];
        xg2 = details.x[details.x.length - 1];
      } else {
        chart.data.detailPeriodLen = periodLen;
        const totalRange = chart.data.pieZoomRange;
        xg1 = x1 - (totalRange - periodLen) / 2;
        xg2 = xg1 + totalRange;
        x2 = x1 + Math.round((totalRange / 7) / periodLen) * periodLen;
        if(xg1 < chart.data.x[0]) {
          xg1 = chart.data.x[0];
          xg2 = xg1 + totalRange;
          if(xg2 > chart.data.x[chart.data.x.length - 1]) {
            xg2 = chart.data.x[chart.data.x.length - 1] + periodLen;
          }
        } else if(xg2 > chart.data.x[chart.data.x.length - 1]) {
          xg2 = chart.data.x[chart.data.x.length - 1] + periodLen;
          xg1 = xg2 - totalRange;
          if(xg1 < chart.data.x[0]) {
            xg1 = chart.data.x[0];
          }
        }
      }
      xg1 = Math.round(xg1 / periodLen) * periodLen;
      xg2 = Math.round(xg2 / periodLen) * periodLen;
      if(chart.graphStyle !== 'area') {
        chart.insertDetails(xg1, xg2, details);
      }
      chart.state.xgMin = xg1;
      chart.state.xgMax = xg2;
    } else {
      chart.updateSpeed(chart.zoomEnterSpeed / (chart.graphStyle === 'area' ? 2 : 1));
      chart.$h1.classList.remove('tchart--header__hidden');
      chart.$zoom.classList.remove('tchart--zoom__visible');
      if(chart.data.details) {
        if(!chart.data.subchart.show) {
          chart.$el.classList.add('tchart__no-subchart');
        } else {
          chart.$el.classList.remove('tchart__no-subchart');
        }
      }
      chart.state.zoomDir = -1;
      x1 = chart.state.zoomSaved.x1;
      x2 = chart.state.zoomSaved.x2;
      xg1 = chart.state.zoomSaved.xg1;
      xg2 = chart.state.zoomSaved.xg2;
      chart.state.xgMin = chart.state.zoomSaved.xgMin;
      chart.state.xgMax = chart.state.zoomSaved.xgMax;
    }
    chart.axisY.setForceUpdate(true);
    chart.axisY.setAnimation(true);
    chart.axisX.setAnimation(true);
    let duration = 450;
    let delayMain = 0;
    let delayZoom = 0;
    if(chart.graphStyle === 'area') {
      duration = 350;
      if(enabled) {
        delayZoom = duration * 0.95;
      } else {
        delayMain = duration * 0.95;
      }
    }
    const reducedRange = chart.reduceGlobalRange({
      x1: x1,
      x2: x2,
      xg1: xg1,
      xg2: xg2,
      useSaved: !enabled
    });
    if(reducedRange.isReduced) {
      x1 = reducedRange.x1;
      x2 = reducedRange.x2;
      xg1 = reducedRange.xg1;
      xg2 = reducedRange.xg2;
    }
    chart.state.xg1Ind = Math.floor(getXIndex(enabled ? chart.data.x : chart.data.saved.x, xg1));
    chart.state.xg2Ind = Math.ceil(getXIndex(enabled ? chart.data.x : chart.data.saved.x, xg2));
    const rangeGraph = chart.getYMinMax(x1, x2, false, true, !enabled);
    const rangeMini = chart.getYMinMax(xg1, xg2, true, false, !enabled);
    document.body.style.pointerEvents = 'none';
    setTimeout(() => {
      if(!enabled) {
        chart.state.zoomMode = false;
        if(chart.graphStyle !== 'area') {
          chart.revertDetails();
        }
      }
      document.body.style.pointerEvents = '';
      chart.composer.render({
        top: true,
        bottom: true
      });
    }, duration + 20 + (chart.graphStyle === 'area' ? duration * 0.9 : 0));
    chart.state.zoomMorph = enabled ? 0 : 1;
    props.push({
      prop: 'zoomMorph',
      state: chart.state,
      end: enabled ? 1 : 0,
      duration: duration,
      delay: delayZoom,
      group: {
        top: true,
        bottom: true
      }
    });
    pushXRangeAnimationProps(props, chart.state, {x1, x2, xg1, xg2}, {
      duration,
      delay: delayMain
    });
    pushYRangeAnimationProps(props, chart, rangeGraph, {
      duration,
      delay: delayMain
    });
    pushYRangeAnimationProps(props, chart, rangeMini, {
      isMini: true,
      duration,
      delay: delayMain
    });
    chart.animator.add(props);
  };
}

export const zoomMethods = {
  toggleSlave(enabled, zoomSpecialOrigin, details, speed) {
    const props = [];
    this.updateSpeed(speed);
    if(this.state.zoomModeSlave === enabled) {
      return;
    }
    this.state.zoomSpecialOrigin = zoomSpecialOrigin;
    if(enabled) {
      this.state.zoomModeSlave = true;
      this.switchers.switchers.forEach((div, ind) => {
        div.classList.add('tchart--switcher__visible');
        div.getElementsByTagName('span')[0].textContent = details.names[ind];
      });
      this.tip.labels.forEach((item, ind) => {
        item.$label.textContent = details.names[ind];
      });
      this.data.x = details.x;
      const e = [];
      for(let i = 0; i < details.y.length; i++) {
        this.data.ys[i].y = details.y[i];
        const isVisible = details.hidden.indexOf(this.data.ys[i].id) === -1;
        this.state[`e_${i}`] = isVisible;
        this.state[`o_${i}`] = isVisible ? 1 : 0;
        this.state[`om_${i}`] = isVisible ? 1 : 0;
        e[i] = isVisible;
      }
      this.switchers.render(e);
      const x1 = this.data.x[0];
      const x2 = this.data.x[this.data.x.length - 1];
      this.data.dates = [];
      this.data.datesShort = [];
      this.data.datesRange = [];
      const xTooltipFormatter = getFormatter('xTooltipFormatter', this.data, 1);
      const xTickFormatter = getFormatter('xTickFormatter', this.data, 1);
      const xRangeFormatter = getFormatter('xRangeFormatter', this.data, 1);
      let maxXTickLength = 0;
      for(let i = 0; i < this.data.x.length; i++) {
        this.data.dates[i] = xTooltipFormatter(this.data.x[i], true);
        this.data.datesShort[i] = xTickFormatter(this.data.x[i], true);
        this.data.datesRange[i] = xRangeFormatter(this.data.x[i], true);
        if(this.data.datesShort[i].length > maxXTickLength) {
          maxXTickLength = this.data.datesShort[i].length;
        }
      }
      this.data.maxXTickLength = maxXTickLength;
      this.data.subchart = details.subchart;
      this.data.hidden = details.hidden;
      const defaultZoom = this.getDefaultZoom({
        x1: x1,
        x2: x2,
        xg1: x1,
        xg2: x2,
        default: this.data.subchart.defaultZoom
      });
      this.state.x1 = defaultZoom.x1;
      this.state.x2 = defaultZoom.x2;
      this.state['xCount'] = this.data.x.length;
      this.state['xg1'] = x1;
      this.state['xg2'] = x2;
      this.state['xg1Ind'] = 0;
      this.state['xg2Ind'] = this.data.x.length - 1;
      this.state['xMainMin'] = x1;
      this.state['xMainMax'] = x2;
      this.state['xgMin'] = x1;
      this.state['xgMax'] = x2;
      const reducedRange = this.reduceGlobalRange({});
      if(reducedRange.isReduced) {
        this.state.x1 = reducedRange.x1;
        this.state.x2 = reducedRange.x2;
        this.state.xg1 = reducedRange.xg1;
        this.state.xg2 = reducedRange.xg2;
        this.state.xg1Ind = reducedRange.xg1Ind;
        this.state.xg2Ind = reducedRange.xg2Ind;
      }
      const rangeGraph = this.getYMinMax(this.state.x1, this.state.x2, false, true);
      const rangeMini = this.getYMinMax(x1, x2, true);
      this.state['y1'] = rangeGraph.min;
      this.state['y2'] = rangeGraph.max;
      this.state['y1m'] = rangeMini.min;
      this.state['y2m'] = rangeMini.max;
    } else {
      this.switchers.switchers.forEach((div) => {
        div.classList.remove('tchart--switcher__visible');
      });
    }
    const durationY = 450;
    setTimeout(() => {
      if(!enabled) {
        this.state.zoomModeSlave = false;
      }
    }, durationY + 20);
    this.state.slaveVisibility = enabled ? 0 : 1;
    props.push({
      prop: 'slaveVisibility',
      state: this.state,
      end: enabled ? 1 : 0,
      duration: durationY,
      group: {
        top: true,
        bottom: true
      }
    });
    this.animator.add(props);
  },

  toggleZoomSpecial(enabled, dt, details) {
    const props = [];
    if(this.state.zoomModeSpecial === enabled) {
      return;
    }
    const speed = this.updateSpeed();
    if(enabled) {
      const scale = (this.state.x2 - this.state.x1) / (this.state.dims.graph.w - this.settings.PADD[3] - this.settings.PADD[1]);
      const lPaddInDt = this.settings.PADD[3] * scale;
      const rPaddInDt = this.settings.PADD[1] * scale;
      this.state.zoomSpecialOrigin = (dt - this.state.x1 + lPaddInDt) / (this.state.x2 - this.state.x1 + lPaddInDt + rPaddInDt);
      this.state.zoomModeSpecial = true;
      this.$h1.classList.add('tchart--header__hidden');
      this.$zoom.classList.add('tchart--zoom__visible');
      this.switchers.switchers.forEach((div) => {
        div.classList.remove('tchart--switcher__visible');
      });
      this.slaveChart.toggleSlave(true, this.state.zoomSpecialOrigin, details, speed);
    } else {
      this.$h1.classList.remove('tchart--header__hidden');
      this.$zoom.classList.remove('tchart--zoom__visible');
      this.switchers.switchers.forEach((div) => {
        div.classList.add('tchart--switcher__visible');
      });
      this.slaveChart.toggleSlave(false, this.state.zoomSpecialOrigin, null, speed);
    }
    const durationY = 450;
    document.body.style.pointerEvents = 'none';
    setTimeout(() => {
      if(!enabled) {
        this.state.zoomModeSpecial = false;
      }
      document.body.style.pointerEvents = '';
    }, durationY + 20);
    this.state.masterVisibility = enabled ? 1 : 0;
    props.push({
      prop: 'masterVisibility',
      state: this.state,
      end: enabled ? 0 : 1,
      duration: durationY,
      group: {
        top: true,
        bottom: true
      }
    });
    this.animator.add(props);
  },

  insertDetails(xg1, xg2, details) {
    const startMain = Math.ceil(getXIndex(this.data.x, xg1));
    let endMain = Math.ceil(getXIndex(this.data.x, xg2));
    const startDetail = 0;
    const endDetail = details.x.length - 1;
    if(xg2 > this.data.x[endMain]) {
      endMain++;
    }
    const xl1 = 0;
    const xl2 = startMain;
    const xr1 = endMain - (this.graphStyle === 'bar' || this.graphStyle === 'step' ? 1 : 0);
    const xr2 = this.data.x.length - 1;
    const newX = [];
    const newDates = [];
    const newDatesShort = [];
    const newDatesRange = [];
    let newInd, y, yFrom, origY, origYDet;
    const newY = [];
    const newYFrom = [];
    for(let i = xl1; i < xl2; i++) {
      newInd = i - xl1;
      newX[newInd] = this.data.x[i];
      newDates[newInd] = this.data.dates[i];
      newDatesShort[newInd] = this.data.datesShort[i];
      newDatesRange[newInd] = this.data.datesRange[i];
    }
    for(let j = 0; j < this.data.ys.length; j++) {
      newY[j] = newY[j] || [];
      y = newY[j];
      origY = this.data.ys[j].y;
      for(let i = xl1; i < xl2; i++) {
        y[i - xl1] = origY[i];
      }
    }
    const ndx = [];
    const fdx = [];
    const cdx = [];
    const xTooltipFormatter = getFormatter('xTooltipFormatter', this.data, 1);
    const xTickFormatter = getFormatter('xTickFormatter', this.data, 1);
    const xRangeFormatter = getFormatter('xRangeFormatter', this.data, 1);
    let maxXTickLength = 0;
    for(let i = startDetail; i <= endDetail; i++) {
      newInd = i - startDetail + xl2;
      newX[newInd] = details.x[i];
      newDates[newInd] = xTooltipFormatter(newX[newInd], true);
      newDatesShort[newInd] = xTickFormatter(newX[newInd], true);
      newDatesRange[newInd] = xRangeFormatter(newX[newInd], true);
      if(newDatesShort[newInd].length > maxXTickLength) {
        maxXTickLength = newDatesShort[newInd].length;
      }
      const dx = getXIndex(this.data.x, newX[newInd]);
      ndx[i] = dx;
      fdx[i] = Math.floor(dx);
      cdx[i] = Math.ceil(dx);
    }
    this.data.details.maxXTickLength = maxXTickLength;
    for(let j = 0; j < this.data.ys.length; j++) {
      newY[j] = newY[j] || [];
      y = newY[j];
      origY = this.data.ys[j].y;
      origYDet = details.y[j];
      newYFrom[j] = newYFrom[j] || [];
      yFrom = newYFrom[j];
      for(let i = startDetail; i <= endDetail; i++) {
        let yInter;
        if(this.graphStyle === 'bar') {
          yInter = origY[fdx[i]] || 0;
        } else if(this.graphStyle === 'step') {
          yInter = origY[fdx[i]];
        } else {
          yInter = origY[fdx[i]] + (ndx[i] - fdx[i]) * (origY[cdx[i]] - origY[fdx[i]]);
        }
        const yDet = origYDet[i];
        if(this.graphStyle !== 'bar') {
          if(isNaN(yInter) && !isNaN(yDet)) {
            yInter = 0;
          }
        }
        y[i - startDetail + xl2] = yDet;
        yFrom[i - startDetail + xl2] = yInter;
      }
    }
    for(let i = xr1 + 1; i <= xr2; i++) {
      newInd = i - xr1 + endDetail + xl2;
      newX[newInd] = this.data.x[i];
      newDates[newInd] = this.data.dates[i];
      newDatesShort[newInd] = this.data.datesShort[i];
      newDatesRange[newInd] = this.data.datesRange[i];
    }
    for(let j = 0; j < this.data.ys.length; j++) {
      newY[j] = newY[j] || [];
      y = newY[j];
      origY = this.data.ys[j].y;
      for(let i = xr1 + 1; i <= xr2; i++) {
        y[i - xr1 + endDetail + xl2] = origY[i];
      }
    }
    this.state.detailInd1 = xl2;
    this.state.detailInd2 = xl2 + endDetail - startDetail;
    this.data.x = newX;
    this.data.dates = newDates;
    this.data.datesShort = newDatesShort;
    this.data.datesRange = newDatesRange;
    for(let j = 0; j < this.data.ys.length; j++) {
      this.data.ys[j].y = newY[j];
      this.data.ys[j].yFrom = newYFrom[j];
    }
  },

  revertDetails() {
    this.data.x = this.data.saved.x;
    this.data.dates = this.data.saved.dates;
    this.data.datesShort = this.data.saved.datesShort;
    this.data.datesRange = this.data.saved.datesRange;
    for(let i = 0; i < this.data.ys.length; ++i) {
      this.data.ys[i].y = this.data.saved.y[i];
    }
  }
};
