import { createEffect, createSignal } from 'solid-js';
import RangeSelector from '@components/rangeSelectorTsx';
export default function RangeSettingSelector(props) {
    const [value, setValue] = createSignal(props.value);
    createEffect(() => {
        setValue(props.value);
    });
    return (<div class="range-setting-selector">
      <div class="range-setting-selector-details">
        <div class="range-setting-selector-name">{props.textLeft}</div>
        <div class="range-setting-selector-value">{props.textRight(value())}</div>
      </div>
      <RangeSelector step={props.step} min={props.minValue} max={props.maxValue} value={props.value} onScrub={(value) => {
            var _a;
            (_a = props.onChange) === null || _a === void 0 ? void 0 : _a.call(props, value);
            setValue(value);
        }} onMouseUp={props.onMouseUp}/>
    </div>);
}
