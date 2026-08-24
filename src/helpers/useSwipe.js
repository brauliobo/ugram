import useGlobalDocumentEvent from '@helpers/useGlobalDocumentEvent';
import { requestRAF } from '@helpers/solid/requestRAF';
import { useIsCleaned } from '@hooks/useIsCleaned';
export default function swipe(element, args) {
    const isCleaned = useIsCleaned();
    let isDragging = false;
    let initialX, initialY;
    const getDiffPointer = (e) => [
        e.clientX - initialX,
        e.clientY - initialY
    ];
    const getDiffTouch = (e) => [
        e.changedTouches[0].clientX - initialX,
        e.changedTouches[0].clientY - initialY
    ];
    function handleStart(e, x, y) {
        if (isDragging)
            return;
        isDragging = true;
        initialX = x;
        initialY = y;
        const { onStart, globalCursor } = args();
        onStart === null || onStart === void 0 ? void 0 : onStart(e);
        if (globalCursor) {
            element.ownerDocument.body.style.setProperty('cursor', globalCursor(), 'important');
            element.style.setProperty('cursor', globalCursor(), 'important');
        }
    }
    let isRAFing = false;
    let callback;
    function handleMove(e, diff) {
        if (!isDragging)
            return;
        callback = () => {
            const { onMove } = args();
            onMove === null || onMove === void 0 ? void 0 : onMove(...diff, e);
        };
        if (isRAFing)
            return;
        isRAFing = true;
        requestRAF(() => {
            isRAFing = false;
            if (!isDragging || isCleaned())
                return;
            callback();
        });
    }
    function handleEnd(e, diff) {
        if (!isDragging)
            return;
        const { onEnd, globalCursor } = args();
        onEnd === null || onEnd === void 0 ? void 0 : onEnd(...diff, e);
        if (globalCursor) {
            element.ownerDocument.body.style.removeProperty('cursor');
            element.style.removeProperty('cursor');
        }
        isDragging = false;
        isRAFing = false;
        initialX = initialY = undefined;
    }
    element.addEventListener('pointerdown', (e) => {
        handleStart(e, e.clientX, e.clientY);
    });
    element.addEventListener('touchstart', (e) => {
        handleStart(e, e.changedTouches[0].clientX, e.changedTouches[0].clientY);
    });
    useGlobalDocumentEvent('pointermove', (e) => {
        handleMove(e, getDiffPointer(e));
    });
    useGlobalDocumentEvent('touchmove', (e) => {
        handleMove(e, getDiffTouch(e));
    });
    useGlobalDocumentEvent('pointermove', (e) => {
        handleMove(e, getDiffPointer(e));
    });
    useGlobalDocumentEvent('pointerup', (e) => {
        handleEnd(e, getDiffPointer(e));
    });
    useGlobalDocumentEvent('touchend', (e) => {
        handleEnd(e, getDiffTouch(e));
    });
}
