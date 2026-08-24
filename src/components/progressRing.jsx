import { createRoot, createSignal } from 'solid-js';
import classNames from '@helpers/string/classNames';
export const DEFAULT_STROKE_WIDTH = 3.5;
// Shared radius formula so this component and the imperative resize path in
// wrappers/video.ts compute the same value (the strokeWidth*2 inset is the
// original constant: at the default 3.5 it equals halfSize - 7).
export function getProgressRingRadius(size, strokeWidth = DEFAULT_STROKE_WIDTH) {
    return size / 2 - strokeWidth * 2;
}
export function getProgressRingCircumference(size, strokeWidth = DEFAULT_STROKE_WIDTH) {
    return 2 * Math.PI * getProgressRingRadius(size, strokeWidth);
}
export default function ProgressRing(props) {
    var _a, _b;
    const strokeWidth = () => { var _a; return (_a = props.strokeWidth) !== null && _a !== void 0 ? _a : DEFAULT_STROKE_WIDTH; };
    const radius = () => getProgressRingRadius(props.size, strokeWidth());
    const circumference = () => getProgressRingCircumference(props.size, strokeWidth());
    const dashoffset = () => circumference() * (1 - Math.max(0, Math.min(1, props.progress || 0)));
    return (<svg ref={props.ref} class={classNames('progress-ring', props.class)} width={props.size} height={props.size} style={{ transform: 'rotate(-90deg)' }}>
      <circle ref={props.circleRef} class="progress-ring__circle" stroke={(_a = props.stroke) !== null && _a !== void 0 ? _a : 'white'} stroke-opacity={(_b = props.strokeOpacity) !== null && _b !== void 0 ? _b : 0.3} stroke-width={strokeWidth()} cx={props.size / 2} cy={props.size / 2} r={radius()} fill="transparent" style={{
            'stroke-dasharray': `${circumference()} ${circumference()}`,
            'stroke-dashoffset': '' + dashoffset()
        }}/>
    </svg>);
}
// Imperative wrapper for non-Solid / class-based call sites. Owns its own
// reactive root; call destroy() to dispose (e.g. from middleware.onDestroy).
// Both progress and size can be driven imperatively; keeping them as signals
// ensures a resize recomputes the circle geometry without losing progress.
export function createProgressRing(opts) {
    return createRoot((dispose) => {
        var _a;
        const [progress, setProgress] = createSignal((_a = opts.progress) !== null && _a !== void 0 ? _a : 0);
        const [size, setSize] = createSignal(opts.size);
        // Capture the real DOM nodes via refs — they're set synchronously while the
        // component body runs. The component's RETURN value is the HMR wrapper (not
        // the <svg>), so we can't use it as the element.
        let element;
        let circle;
        ProgressRing({
            get size() {
                return size();
            },
            strokeWidth: opts.strokeWidth,
            stroke: opts.stroke,
            strokeOpacity: opts.strokeOpacity,
            class: opts.class,
            get progress() {
                return progress();
            },
            ref: (svg) => element = svg,
            circleRef: (c) => circle = c
        });
        return { element, circle, setProgress, setSize, destroy: dispose };
    });
}
