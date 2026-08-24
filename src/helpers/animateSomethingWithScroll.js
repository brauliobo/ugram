import { animateSingle } from '@helpers/animation';
import { dispatchHeavyAnimationEvent } from '@hooks/useHeavyAnimationCheck';
export default function animateSomethingWithScroll(promise, scrollable, scrollSaver) {
    let finished = false;
    promise.then(() => {
        finished = true;
    });
    dispatchHeavyAnimationEvent(promise);
    animateSingle(() => {
        if (finished) {
            return false;
        }
        scrollSaver.restore();
        return true;
    }, scrollable.container);
}
