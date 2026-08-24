import { defaultEasing } from '@helpers/easings';
import { lerp } from '@helpers/lerp';
import { requestRAF } from '@helpers/solid/requestRAF';
export { simpleEasing } from '@helpers/easings';
export function animateValue(start, end, duration, callback, { easing = defaultEasing, onEnd = () => { } } = {}) {
    let startTime;
    let canceled = false;
    function animateFrame() {
        if (canceled)
            return;
        const currentTime = performance.now();
        if (!startTime)
            startTime = currentTime;
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const easedProgress = easing(progress);
        if (start instanceof Array && end instanceof Array) {
            const currentValues = start.map((startVal, index) => lerp(startVal, end[index], easedProgress));
            callback(currentValues);
        }
        else {
            callback(lerp(start, end, easedProgress));
        }
        if (progress < 1) {
            requestRAF(animateFrame);
        }
        else {
            onEnd();
        }
    }
    requestRAF(animateFrame);
    return () => {
        canceled = true;
    };
}
