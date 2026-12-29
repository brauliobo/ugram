import clamp from '@helpers/number/clamp';
import {
  DEFAULT_MIN_TRIM_SPAN_RATIO,
  isTrimRangeActive,
  normalizeTrimRange
} from '@helpers/audio/trimAudioBlob';

function getClientX(event) {
  if(typeof event.clientX === 'number') {
    return event.clientX;
  }
  const touch = event.touches?.[0] || event.changedTouches?.[0];
  return touch ? touch.clientX : undefined;
}

export default class TrimOverlay {
  constructor(opts) {
    this.classPrefix = opts.classPrefix;
    this.containerEl = opts.containerEl;
    this.onTrimChange = opts.onTrimChange;
    this.minSpanRatio = opts.minSpanRatio ?? DEFAULT_MIN_TRIM_SPAN_RATIO;
    this.startRatio = 0;
    this.endRatio = 1;
    this.enabled = false;
    this.draggingEdge = undefined;
    this.activePointerId = undefined;

    const p = this.classPrefix;
    this.element = document.createElement('div');
    this.element.classList.add(`${p}-trim`);

    this.maskStartEl = document.createElement('div');
    this.maskStartEl.classList.add(`${p}-trim-mask`, `${p}-trim-mask--start`);

    this.selectionEl = document.createElement('div');
    this.selectionEl.classList.add(`${p}-trim-selection`);

    this.maskEndEl = document.createElement('div');
    this.maskEndEl.classList.add(`${p}-trim-mask`, `${p}-trim-mask--end`);

    this.startHandleEl = this.createHandle('start', opts.startLabel || 'Trim start');
    this.endHandleEl = this.createHandle('end', opts.endLabel || 'Trim end');

    this.element.append(
      this.maskStartEl,
      this.selectionEl,
      this.maskEndEl,
      this.startHandleEl,
      this.endHandleEl
    );

    this.onWindowMove = (e) => {
      if(!this.draggingEdge) {
        return;
      }
      if(this.activePointerId !== undefined && e.pointerId !== undefined && e.pointerId !== this.activePointerId) {
        return;
      }
      const clientX = getClientX(e);
      if(clientX === undefined) {
        return;
      }
      const rect = this.containerEl.getBoundingClientRect();
      if(rect.width <= 0) {
        return;
      }
      e.preventDefault?.();
      const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
      this.applyEdgeDrag(this.draggingEdge, ratio);
    };

    this.onWindowUp = (e) => {
      if(!this.draggingEdge) {
        return;
      }
      if(this.activePointerId !== undefined && e.pointerId !== undefined && e.pointerId !== this.activePointerId) {
        return;
      }
      this.stopDragging();
    };

    this.bindHandleEvents(this.startHandleEl, 'start');
    this.bindHandleEvents(this.endHandleEl, 'end');
    this.render();
  }

  createHandle(edge, label) {
    const p = this.classPrefix;
    const handle = document.createElement('button');
    handle.type = 'button';
    handle.classList.add(`${p}-trim-handle`, `${p}-trim-handle--${edge}`);
    handle.dataset.trimEdge = edge;
    handle.setAttribute('role', 'slider');
    handle.setAttribute('aria-label', label);
    handle.setAttribute('aria-valuemin', '0');
    handle.setAttribute('aria-valuemax', '100');
    return handle;
  }

  bindHandleEvents(handle, edge) {
    const startDrag = (e) => {
      if(!this.enabled) {
        return;
      }
      if(e.type === 'mousedown' && this.draggingEdge) {
        return;
      }
      if(typeof e.button === 'number' && e.button !== 0) {
        return;
      }
      e.preventDefault?.();
      e.stopPropagation?.();
      this.draggingEdge = edge;
      this.activePointerId = e.pointerId;
      this.element.classList.add(`${this.classPrefix}-trim--dragging`);
      window.addEventListener('pointermove', this.onWindowMove);
      window.addEventListener('mousemove', this.onWindowMove);
      window.addEventListener('touchmove', this.onWindowMove, {passive: false});
      window.addEventListener('pointerup', this.onWindowUp);
      window.addEventListener('pointercancel', this.onWindowUp);
      window.addEventListener('mouseup', this.onWindowUp);
      window.addEventListener('touchend', this.onWindowUp);
      window.addEventListener('touchcancel', this.onWindowUp);
    };

    const stopClick = (e) => {
      e.preventDefault?.();
      e.stopPropagation?.();
    };

    const onKeyDown = (e) => {
      if(!this.enabled) {
        return;
      }
      const step = e.shiftKey ? 0.05 : 0.02;
      const current = edge === 'start' ? this.startRatio : this.endRatio;
      let next;
      if(e.key === 'ArrowLeft') {
        next = current - step;
      } else if(e.key === 'ArrowRight') {
        next = current + step;
      } else if(e.key === 'Home') {
        next = edge === 'start' ? 0 : this.startRatio + this.minSpanRatio;
      } else if(e.key === 'End') {
        next = edge === 'end' ? 1 : this.endRatio - this.minSpanRatio;
      } else {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      this.applyEdgeDrag(edge, clamp(next, 0, 1));
    };

    handle.addEventListener('pointerdown', startDrag);
    handle.addEventListener('mousedown', startDrag);
    handle.addEventListener('touchstart', startDrag, {passive: false});
    handle.addEventListener('click', stopClick);
    handle.addEventListener('keydown', onKeyDown);
  }

  applyEdgeDrag(edge, ratio) {
    const safeMinSpan = clamp(this.minSpanRatio, 1e-4, 1);
    let nextStart = this.startRatio;
    let nextEnd = this.endRatio;
    if(edge === 'start') {
      nextStart = clamp(ratio, 0, Math.max(0, this.endRatio - safeMinSpan));
    } else {
      nextEnd = clamp(ratio, Math.min(1, this.startRatio + safeMinSpan), 1);
    }
    this.setRange(nextStart, nextEnd, {silent: false, activeEdge: edge});
  }

  stopDragging() {
    this.draggingEdge = undefined;
    this.activePointerId = undefined;
    this.element.classList.remove(`${this.classPrefix}-trim--dragging`);
    window.removeEventListener('pointermove', this.onWindowMove);
    window.removeEventListener('mousemove', this.onWindowMove);
    window.removeEventListener('touchmove', this.onWindowMove);
    window.removeEventListener('pointerup', this.onWindowUp);
    window.removeEventListener('pointercancel', this.onWindowUp);
    window.removeEventListener('mouseup', this.onWindowUp);
    window.removeEventListener('touchend', this.onWindowUp);
    window.removeEventListener('touchcancel', this.onWindowUp);
  }

  setEnabled(enabled) {
    this.enabled = !!enabled;
    if(!this.enabled) {
      this.stopDragging();
    }
    this.element.classList.toggle(`${this.classPrefix}-trim--enabled`, this.enabled);
    this.element.setAttribute('aria-hidden', this.enabled ? 'false' : 'true');
  }

  setMinSpanRatio(minSpanRatio) {
    this.minSpanRatio = clamp(
      Number.isFinite(minSpanRatio) ? minSpanRatio : DEFAULT_MIN_TRIM_SPAN_RATIO,
      1e-4,
      1
    );
    const normalized = normalizeTrimRange(this.startRatio, this.endRatio, this.minSpanRatio);
    this.startRatio = normalized.startRatio;
    this.endRatio = normalized.endRatio;
    this.render();
  }

  setRange(startRatio, endRatio, {silent = false, activeEdge} = {}) {
    const normalized = normalizeTrimRange(startRatio, endRatio, this.minSpanRatio);
    const changed = Math.abs(normalized.startRatio - this.startRatio) > 1e-6 ||
      Math.abs(normalized.endRatio - this.endRatio) > 1e-6;
    this.startRatio = normalized.startRatio;
    this.endRatio = normalized.endRatio;
    this.render();
    const state = this.getRange();
    if(!silent && (changed || activeEdge)) {
      this.onTrimChange?.({...state, activeEdge});
    }
    return state;
  }

  getRange() {
    return {
      startRatio: this.startRatio,
      endRatio: this.endRatio,
      isTrimmed: isTrimRangeActive(this.startRatio, this.endRatio)
    };
  }

  reset({silent = true} = {}) {
    return this.setRange(0, 1, {silent});
  }

  render() {
    const startPct = `${(this.startRatio * 100).toFixed(3)}%`;
    const endPct = `${(this.endRatio * 100).toFixed(3)}%`;
    const spanPct = `${((this.endRatio - this.startRatio) * 100).toFixed(3)}%`;
    const rightMaskPct = `${((1 - this.endRatio) * 100).toFixed(3)}%`;
    const trimmed = isTrimRangeActive(this.startRatio, this.endRatio);

    this.maskStartEl.style.width = startPct;
    this.selectionEl.style.left = startPct;
    this.selectionEl.style.width = spanPct;
    this.maskEndEl.style.width = rightMaskPct;
    this.startHandleEl.style.left = startPct;
    this.endHandleEl.style.left = endPct;

    this.startHandleEl.setAttribute('aria-valuenow', String(Math.round(this.startRatio * 100)));
    this.endHandleEl.setAttribute('aria-valuenow', String(Math.round(this.endRatio * 100)));
    this.element.classList.toggle(`${this.classPrefix}-trim--trimmed`, trimmed);
  }

  destroy() {
    this.stopDragging();
    this.element.remove();
  }
}
