import { createSignal, onMount, onCleanup, createEffect } from 'solid-js';
import attachGrabListeners from '@helpers/dom/attachGrabListeners';
import clamp from '@helpers/number/clamp';
import I18n from '@lib/langPack';
import classNames from '@helpers/string/classNames';
export default function RangeSelector(props) {
    var _a, _b;
    const [mousedown, setMousedown] = createSignal(false);
    const [rect, setRect] = createSignal();
    const [value, setValue] = createSignal(props.value || 0);
    let containerRef;
    let filledRef;
    let seekRef;
    let removeListeners;
    const min = (_a = props.min) !== null && _a !== void 0 ? _a : 0;
    const max = (_b = props.max) !== null && _b !== void 0 ? _b : 0;
    const step = props.step;
    const withTransition = props.withTransition || false;
    const useTransform = props.useTransform || false;
    const useProperty = props.useProperty || false;
    const vertical = props.vertical || false;
    const offsetAxisValue = props.offsetAxisValue || 0;
    const stepStr = '' + step;
    const index = stepStr.indexOf('.');
    const decimals = index === -1 ? 0 : stepStr.length - index - 1;
    const setFilled = (val) => {
        let percents = (val - min) / (max - min);
        percents = clamp(percents, 0, 1);
        // using scaleX and width even with vertical because it will be rotated
        if (useTransform) {
            filledRef.style.transform = `scaleX(${percents})`;
        }
        else if (useProperty) {
            containerRef.style.setProperty('--progress', '' + percents);
        }
        else {
            filledRef.style.width = (percents * 100) + '%';
        }
    };
    const setProgress = (val) => {
        seekRef.value = '' + val;
        setFilled(+seekRef.value); // clamp
        setValue(+seekRef.value);
    };
    const onInput = () => {
        var _a;
        const val = +seekRef.value;
        setFilled(val);
        setValue(val);
        (_a = props.onScrub) === null || _a === void 0 ? void 0 : _a.call(props, val);
    };
    const onMouseMove = (event) => {
        scrub(event);
    };
    const onMouseDown = (event) => {
        var _a;
        setRect(containerRef.getBoundingClientRect());
        setMousedown(true);
        scrub(event);
        containerRef.classList.add('is-focused');
        (_a = props.onMouseDown) === null || _a === void 0 ? void 0 : _a.call(props, event);
    };
    const onMouseUp = (event) => {
        var _a;
        setMousedown(false);
        containerRef.classList.remove('is-focused');
        (_a = props.onMouseUp) === null || _a === void 0 ? void 0 : _a.call(props, event);
    };
    const scrub = (event, snapValue) => {
        var _a;
        const currentRect = rect();
        if (!currentRect)
            return 0;
        let rectMax = vertical ? currentRect.height : currentRect.width;
        if (offsetAxisValue) {
            rectMax -= offsetAxisValue;
        }
        let offsetAxisValue_ = clamp(vertical ?
            -(event.y - currentRect.bottom) :
            event.x - currentRect.left - offsetAxisValue / 2, 0, rectMax);
        if (!vertical && I18n.getIsRTL()) {
            offsetAxisValue_ = rectMax - offsetAxisValue_;
        }
        let val = min + (offsetAxisValue_ / rectMax * (max - min));
        if ((val - min) < ((max - min) / 2)) {
            val -= step / 10;
        }
        val = +val.toFixed(decimals);
        val = clamp(val, min, max);
        if (snapValue)
            val = snapValue(val);
        setProgress(val);
        (_a = props.onScrub) === null || _a === void 0 ? void 0 : _a.call(props, val);
        return val;
    };
    onMount(() => {
        // Set initial value
        if (props.value) {
            setProgress(props.value);
        }
        removeListeners = attachGrabListeners(containerRef, onMouseDown, onMouseMove, onMouseUp);
    });
    onCleanup(() => {
        removeListeners === null || removeListeners === void 0 ? void 0 : removeListeners();
    });
    // Update value when props change
    createEffect(() => {
        if (props.value !== undefined) {
            setProgress(props.value);
        }
    });
    return (<div ref={containerRef} class={classNames('progress-line', useTransform && 'use-transform', withTransition && 'with-transition')}>
      <div ref={filledRef} class="progress-line__filled"/>
      <input ref={seekRef} class="progress-line__seek" type="range" step={step} min={min} max={max} value={value()} onInput={onInput}/>
      {props.children}
    </div>);
}
