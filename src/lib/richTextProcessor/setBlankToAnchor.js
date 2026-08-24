export default function setBlankToAnchor(anchor) {
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    return anchor;
}
