import createMiddleware from '@helpers/solid/createMiddleware';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import { createEffect, createSignal, onCleanup } from 'solid-js';
export function hasRichWebPagePreview(page) {
    var _a;
    return page._ === 'webPage' && !!(page.photo ||
        page.document ||
        page.site_name ||
        page.title ||
        page.author ||
        page.description ||
        page.cached_page ||
        ((_a = page.attributes) === null || _a === void 0 ? void 0 : _a.length));
}
function makeWebPagePreviewMediaResponsive(box) {
    const preview = box.querySelector('.webpage-preview');
    if (!preview)
        return;
    const width = Number.parseFloat(preview.style.width);
    const height = Number.parseFloat(preview.style.height);
    if (!(width > 0) || !(height > 0))
        return;
    // Bubble media is sized inline. In the narrower popup max-width reduces only
    // its width, so keep the original ratio instead of leaving the stale height.
    preview.style.aspectRatio = `${width} / ${height}`;
    preview.style.height = 'auto';
}
export default function PollLinkWebPagePreview(props) {
    const { appImManager } = useHotReloadGuard();
    const [rendered, setRendered] = createSignal(false);
    let container;
    createEffect(() => {
        var _a;
        const media = props.media;
        const middlewareHelper = createMiddleware();
        const middleware = middlewareHelper.get();
        let box;
        setRendered(false);
        container.replaceChildren();
        const bubbles = (_a = appImManager.chat) === null || _a === void 0 ? void 0 : _a.bubbles;
        if (!bubbles) {
            middlewareHelper.destroy();
            return;
        }
        void bubbles.renderWebPagePreview({
            message: props.message,
            media,
            middleware
        }).then((renderedBox) => {
            if (!middleware() || !renderedBox)
                return;
            box = renderedBox;
            makeWebPagePreviewMediaResponsive(box);
            box.addEventListener('click', handleClick);
            container.replaceChildren(box);
            setRendered(true);
        }).catch(() => undefined);
        const handleClick = (event) => {
            var _a, _b;
            const target = event.target instanceof Element ? event.target : undefined;
            const nestedAnchor = target === null || target === void 0 ? void 0 : target.closest('a');
            if (nestedAnchor && nestedAnchor !== box) {
                if (box.dataset.callback === 'showMaskedAlert') {
                    const handled = (_a = appImManager.chat) === null || _a === void 0 ? void 0 : _a.bubbles.dispatchWebPageClick(box, event);
                    if (handled)
                        props.onClose(false);
                    return;
                }
                queueMicrotask(() => props.onClose(false));
                return;
            }
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
                return;
            const handled = (_b = appImManager.chat) === null || _b === void 0 ? void 0 : _b.bubbles.dispatchWebPageClick(box, event);
            if (handled)
                props.onClose(false);
        };
        onCleanup(() => {
            box === null || box === void 0 ? void 0 : box.removeEventListener('click', handleClick);
            middlewareHelper.destroy();
            container.replaceChildren();
            setRendered(false);
        });
    });
    return <div ref={container} class={rendered() ? props.class : undefined}/>;
}
