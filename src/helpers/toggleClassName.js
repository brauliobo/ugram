export default function toggleClassName(className, elements, disable) {
    elements.forEach((element) => {
        element.classList.toggle(className, disable);
    });
    return () => toggleClassName(className, elements, !disable);
}
