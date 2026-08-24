export default function isInputEmpty(element, allowStartingSpace) {
    let value;
    if (element.isContentEditable || element.tagName !== 'INPUT') {
        if (element.querySelector('.emoji, .custom-emoji, .custom-emoji-placeholder')) {
            return false;
        }
        /* const value = element.innerText;
    
        return !value.trim() && !serializeNodes(Array.from(element.childNodes)).trim(); */
        // return !getRichValueWithCaret(element, false, false).value.trim();
        value = element.textContent;
    }
    else {
        value = element.value;
    }
    if (!allowStartingSpace) {
        return !value.trim();
    }
    return !value;
}
