export default function reflowScrollableElement(element) {
    element.style.display = 'none';
    void element.offsetLeft; // reflow
    element.style.display = '';
}
