var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createEffect, createMemo, createSignal, on, onCleanup, onMount } from 'solid-js';
import { doubleRaf } from '@helpers/schedulers';
import { hexToRgb } from '@helpers/color';
import _ColorPicker from '@components/colorPicker';
import ripple from '@components/ripple';
import { useMediaEditorContext } from '@components/mediaEditor/context';
import { delay } from '@components/mediaEditor/utils';
export const colorPickerSwatches = [
    '#ffffff',
    '#fe4438',
    '#ff8901',
    '#ffd60a',
    '#33c759',
    '#62e5e0',
    '#0a84ff',
    '#bd5cf3'
];
const normalPickerWidth = 200;
const pickerHeight = 120;
const normalSliderWidth = 304;
const normalContainerSize = 384;
export default function ColorPicker(props) {
    const { actions } = useMediaEditorContext();
    const [collapsed, setCollapsed] = createSignal(colorPickerSwatches.includes(props.value));
    const [collapsing, setCollapsing] = createSignal(false);
    const [containerSize, setContainerSize] = createSignal(normalContainerSize);
    const pickerBoxWidth = createMemo(() => Math.max(0, normalPickerWidth + containerSize() - normalContainerSize));
    const sliderWidth = createMemo(() => Math.max(0, normalSliderWidth + containerSize() - normalContainerSize));
    let sizeContainer;
    const swatch = (hexColor, i) => (<div class="media-editor__color-picker-swatch" classList={{ 'media-editor__color-picker-swatch--active': props.value === hexColor && collapsed() }} style={{
            '--color-rgb': hexToRgb(hexColor).join(' '),
            '--i': i
        }} onClick={() => props.onChange(hexColor)}>
      <div class="media-editor__color-picker-swatch-color"/>
    </div>);
    const onCollapseToggle = () => __awaiter(this, void 0, void 0, function* () {
        setCollapsed((prev) => !prev);
        if (collapsed()) {
            setCollapsing(true);
            props.onChange(props.previousColor || colorPickerSwatches[0]);
            yield delay(200);
            setCollapsing(false);
        }
    });
    const colorPicker = new _ColorPicker({
        buildLayout: (parts) => {
            return (<div class="media-editor__color-picker" classList={{ 'media-editor__color-picker--collapsed': collapsed() }} style={{ '--picker-height': pickerHeight + 'px' }}>
          <div class="media-editor__color-picker-swatches">
            {colorPickerSwatches.map(swatch)}
            <div class="media-editor__color-picker-swatch media-editor__color-picker-swatch--gradient" classList={{ 'media-editor__color-picker-swatch--active': !collapsed() }} onClick={onCollapseToggle}>
              <div class="media-editor__color-picker-swatch-color"/>
            </div>

            <div class="media-editor__color-picker-slider">{parts.slider}</div>
          </div>

          <div class="media-editor__color-picker-layout-wrapper">
            <div class="media-editor__color-picker-layout">
              <div class="media-editor__color-picker-box">{parts.pickerBox}</div>
              <div class="media-editor__color-picker-inputs">
                {parts.hexInput}
                {parts.rgbInput}
              </div>
            </div>
          </div>
        </div>);
        },
        pickerBoxWidth: pickerBoxWidth(),
        pickerBoxHeight: pickerHeight,
        sliderWidth: sliderWidth(),
        thickSlider: true
    });
    colorPicker.onChange = (color) => {
        if (color.hex !== props.value)
            props.onChange(color.hex);
        actions.abortDrawerSlide();
    };
    colorPicker.container.querySelectorAll('.media-editor__color-picker-swatch').forEach((element) => {
        ripple(element);
    });
    onMount(() => {
        setContainerSize(sizeContainer.clientWidth);
        const observer = new ResizeObserver(() => {
            setContainerSize(sizeContainer.clientWidth);
        });
        observer.observe(sizeContainer);
        onCleanup(() => {
            observer.disconnect();
        });
    });
    createEffect(() => {
        colorPicker.adjustSize({
            pickerBoxWidth: pickerBoxWidth(),
            pickerBoxHeight: pickerHeight,
            sliderWidth: sliderWidth()
        });
    });
    createEffect(on(() => props.colorKey, () => __awaiter(this, void 0, void 0, function* () {
        yield delay(0);
        const newCollapsed = colorPickerSwatches.includes(props.value);
        if (newCollapsed !== collapsed()) {
            setCollapsed(newCollapsed);
            if (newCollapsed) {
                setCollapsing(true);
                delay(200).then(() => setCollapsing(false));
            }
        }
    })));
    createEffect(on(() => [collapsing(), props.value], () => __awaiter(this, void 0, void 0, function* () {
        yield doubleRaf();
        if (!collapsing() && props.value !== colorPicker.getCurrentColor().hex) {
            colorPicker.setColor(props.value);
        }
    })));
    return <div ref={sizeContainer}>{colorPicker.container}</div>;
}
