import cancelEvent from '@helpers/dom/cancelEvent';
export default function anchorCallback(callback, _cancelEvent = true) {
    const a = document.createElement('a');
    a.href = '#';
    a.onclick = (e) => {
        _cancelEvent && cancelEvent(e);
        callback(e);
    };
    return a;
}
