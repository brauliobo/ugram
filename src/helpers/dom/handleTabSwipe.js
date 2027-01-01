import { cancelContextMenuOpening } from '@helpers/dom/attachContextMenuListener';
import handleHorizontalSwipe from '@helpers/dom/handleHorizontalSwipe';
export const TAB_SWIPE_DISTANCE = 50;

export default function handleTabSwipe(options) {
    return handleHorizontalSwipe(Object.assign(Object.assign({}, options), { onSwipe: (xDiff, yDiff, e) => {
            xDiff *= -1;
            yDiff *= -1;
            if (Math.abs(xDiff) > TAB_SWIPE_DISTANCE) {
                options.onSwipe(xDiff, yDiff, e);
                cancelContextMenuOpening();
                return true;
            }
        } }));
}
