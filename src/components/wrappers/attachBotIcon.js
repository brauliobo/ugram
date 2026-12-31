import customProperties from '@helpers/dom/customProperties';
import textToSvgURL from '@helpers/textToSvgURL';
import {hostEvents, HOST_EVENTS} from '@/host';
import wrapPhoto from '@components/wrappers/photo';
let addedThemeListener = false;
export default function wrapAttachBotIcon({ doc, element: iconElement, size, textColor, strokeWidth }) {
    iconElement.classList.add('is-external');
    if (!addedThemeListener) {
        addedThemeListener = true;
        hostEvents.on(HOST_EVENTS.THEME_CHANGED, () => {
            const elements = document.querySelectorAll('.is-external');
            elements.forEach((element) => {
                const set = element.set;
                set === null || set === void 0 ? void 0 : set(true);
            });
        });
    }
    const set = async(manual) => {
        const svg = iconElement.svg;
        const color = customProperties.getProperty(textColor());
        svg.querySelectorAll('path').forEach((path) => {
            path.setAttributeNS(null, 'fill', color);
            path.style.stroke = color;
            path.style.strokeWidth = strokeWidth() + 'px';
        });
        const url = await textToSvgURL(svg.outerHTML);
        if (!manual) {
            return url;
        }
        iconElement.image.src = url;
    };
    const originalPromise = wrapPhoto({
        container: iconElement,
        photo: doc,
        boxWidth: size,
        boxHeight: size,
        withoutPreloader: true,
        noFadeIn: true,
        noBlur: true,
        processUrl: async(url) => {
            const text = await (await fetch(url)).text();
            const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
            const svg = doc.firstElementChild;
            iconElement.svg = svg;
            iconElement.set = set;
            return set();
        }
    });
    return originalPromise.then(async(ret) => {
        iconElement.style.width = iconElement.style.height = '';
        iconElement.image = ret.images.full;
        await ret.loadPromises.thumb;
        return originalPromise;
    });
}
