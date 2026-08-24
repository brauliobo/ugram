export default function getParents(elem, selector) {
    const parents = [];
    while (elem.parentElement && elem.parentElement !== document.body) {
        elem = elem.parentElement;
        parents.push(elem);
        if (selector && elem.matches(selector)) {
            break;
        }
    }
    return parents;
}
