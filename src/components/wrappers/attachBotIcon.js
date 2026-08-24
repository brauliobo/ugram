var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import customProperties from '@helpers/dom/customProperties';
import textToSvgURL from '@helpers/textToSvgURL';
import rootScope from '@lib/rootScope';
import wrapPhoto from '@components/wrappers/photo';
let addedThemeListener = false;
export default function wrapAttachBotIcon({ doc, element: iconElement, size, textColor, strokeWidth }) {
    iconElement.classList.add('is-external');
    if (!addedThemeListener) {
        addedThemeListener = true;
        rootScope.addEventListener('theme_changed', () => {
            const elements = document.querySelectorAll('.is-external');
            elements.forEach((element) => {
                const set = element.set;
                set === null || set === void 0 ? void 0 : set(true);
            });
        });
    }
    const set = (manual) => __awaiter(this, void 0, void 0, function* () {
        const svg = iconElement.svg;
        const color = customProperties.getProperty(textColor());
        svg.querySelectorAll('path').forEach((path) => {
            path.setAttributeNS(null, 'fill', color);
            path.style.stroke = color;
            path.style.strokeWidth = strokeWidth() + 'px';
        });
        const url = yield textToSvgURL(svg.outerHTML);
        if (!manual) {
            return url;
        }
        iconElement.image.src = url;
    });
    const originalPromise = wrapPhoto({
        container: iconElement,
        photo: doc,
        boxWidth: size,
        boxHeight: size,
        withoutPreloader: true,
        noFadeIn: true,
        noBlur: true,
        processUrl: (url) => __awaiter(this, void 0, void 0, function* () {
            const text = yield (yield fetch(url)).text();
            const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
            const svg = doc.firstElementChild;
            iconElement.svg = svg;
            iconElement.set = set;
            return set();
        })
    });
    return originalPromise.then((ret) => __awaiter(this, void 0, void 0, function* () {
        iconElement.style.width = iconElement.style.height = '';
        iconElement.image = ret.images.full;
        yield ret.loadPromises.thumb;
        return originalPromise;
    }));
}
