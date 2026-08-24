// import I18n from '@lib/langPack';
export default function setInnerHTML(elem, html) {
    setDirection(elem);
    if (html === undefined) {
        elem.replaceChildren();
    }
    else if (typeof (html) === 'string') {
        if (!html)
            elem.replaceChildren();
        else
            elem.textContent = html;
    }
    else {
        elem.replaceChildren(html);
    }
}
export function setDirection(elem) {
    // if(!I18n.isRTL) {
    elem.setAttribute('dir', 'auto');
    // }
}
export function getDirection() {
    return 'auto';
}
