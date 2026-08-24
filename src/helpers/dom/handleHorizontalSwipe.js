import SwipeHandler from '@components/swipeHandler';
import cancelEvent from '@helpers/dom/cancelEvent';
import findUpClassName from '@helpers/dom/findUpClassName';
import isSwipingBackSafari from '@helpers/dom/isSwipingBackSafari';
export default function handleHorizontalSwipe(options) {
    let cancelY = false, hadMove = false;
    return new SwipeHandler(Object.assign(Object.assign({}, options), { verifyTouchTarget: (e) => {
            return !findUpClassName(e.target, 'progress-line') &&
                !isSwipingBackSafari(e) &&
                (options.verifyTouchTarget ? options.verifyTouchTarget(e) : true);
        }, onSwipe: (xDiff, yDiff, e) => {
            xDiff *= -1;
            yDiff *= -1;
            if (!cancelY && Math.abs(yDiff) > 20) {
                return true;
            }
            if (Math.abs(xDiff) > Math.abs(yDiff)) {
                cancelEvent(e);
                cancelY = true;
            }
            else if (!cancelY && Math.abs(yDiff) > Math.abs(xDiff) /*  || Math.abs(yDiff) > 20 */) {
                return true;
            }
            /* if(!cancelY && options.xThreshold !== undefined && xDiff >= options.xThreshold) {
              cancelY = true;
            } */
            hadMove = true;
            return options.onSwipe(xDiff, yDiff, e);
        }, onReset: () => {
            var _a;
            if (hadMove)
                (_a = options.onReset) === null || _a === void 0 ? void 0 : _a.call(options);
            cancelY = hadMove = false;
        }, cancelEvent: false // cannot use cancelEvent on Safari iOS because scroll will be canceled too
     }));
}
