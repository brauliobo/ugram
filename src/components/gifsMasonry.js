var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import deferredPromise from '@helpers/cancellablePromise';
import { doubleRaf } from '@helpers/schedulers';
import rootScope from '@lib/rootScope';
import LazyLoadQueueRepeat2 from '@components/lazyLoadQueueRepeat2';
import wrapVideo from '@components/wrappers/video';
import noop from '@helpers/noop';
import { getMiddleware } from '@helpers/middleware';
import positionElementByIndex from '@helpers/dom/positionElementByIndex';
export default class GifsMasonry {
    constructor(element, group, scrollable, attach = true) {
        this.element = element;
        this.group = group;
        this.scrollable = scrollable;
        this.scrollPromise = Promise.resolve();
        this.timeout = 0;
        this.onScroll = () => {
            if (this.timeout) {
                clearTimeout(this.timeout);
            }
            else {
                this.scrollPromise = deferredPromise();
                // animationIntersector.checkAnimations(true, group);
            }
            this.timeout = window.setTimeout(() => {
                this.timeout = 0;
                this.scrollPromise.resolve();
                // animationIntersector.checkAnimations(false, group);
            }, 150);
        };
        this.processInvisibleDiv = (div) => {
            return this.scrollPromise.then(() => __awaiter(this, void 0, void 0, function* () {
                // return;
                if (this.lazyLoadQueue.intersector.isVisible(div)) {
                    return;
                }
                const thumb = div.querySelector('img, canvas');
                if (thumb) {
                    thumb.classList.remove('hide');
                    yield doubleRaf();
                }
                if (this.lazyLoadQueue.intersector.isVisible(div)) {
                    return;
                }
                div.middlewareHelper.clean();
            }));
        };
        this.managers = rootScope.managers;
        this.middlewareHelper = getMiddleware();
        this.map = new Map();
        this.lazyLoadQueue = new LazyLoadQueueRepeat2(undefined, ({ target, visible }) => {
            if (visible) {
                this.processVisibleDiv(target);
            }
            else {
                this.processInvisibleDiv(target);
            }
        });
        if (attach) {
            this.attach();
        }
    }
    attach() {
        this.scrollable.container.addEventListener('scroll', this.onScroll);
    }
    detach() {
        this.clear();
        this.scrollable.container.removeEventListener('scroll', this.onScroll);
        this.middlewareHelper.destroy();
    }
    clear() {
        this.lazyLoadQueue.clear();
    }
    processVisibleDiv(div) {
        const video = div.querySelector('video');
        if (video) {
            return;
        }
        const load = () => {
            const docId = div.dataset.docId;
            const promise = Promise.all([this.managers.appDocsManager.getDoc(docId), this.scrollPromise]).then((_a) => __awaiter(this, [_a], void 0, function* ([doc]) {
                if (!this.lazyLoadQueue.intersector.isVisible(div)) {
                    this.processInvisibleDiv(div);
                    return;
                }
                div.middlewareHelper.clean();
                const middleware = div.middlewareHelper.get().create().get();
                const res = yield wrapVideo({
                    doc,
                    container: div,
                    lazyLoadQueue: null,
                    // lazyLoadQueue: EmoticonsDropdown.lazyLoadQueue,
                    group: this.group,
                    noInfo: true,
                    noPreview: true,
                    middleware
                });
                const promise = res.loadPromise;
                promise.finally(() => {
                    middleware.onDestroy(() => {
                        var _a;
                        (_a = res.video) === null || _a === void 0 ? void 0 : _a.remove();
                    });
                    if (!middleware() || !this.lazyLoadQueue.intersector.isVisible(div)) {
                        this.processInvisibleDiv(div);
                        return;
                    }
                    const thumb = div.querySelector('img, canvas');
                    thumb && thumb.classList.add('hide');
                });
                return promise;
            }));
            return promise;
        };
        // return load();
        this.lazyLoadQueue.push({ div, load });
    }
    addBatch(docs) {
        docs.forEach((doc) => this.add(doc));
    }
    update(docs) {
        for (const [docId] of this.map) {
            if (!docs.some((doc) => doc.id === docId)) {
                this.delete(docId);
            }
        }
        this.addBatch(docs);
        for (let i = 0, length = docs.length; i < length; ++i) {
            const element = this.map.get(docs[i].id);
            positionElementByIndex(element, this.element, i);
        }
    }
    add(doc, appendTo = this.element) {
        if (this.map.has(doc.id)) {
            return;
        }
        const div = document.createElement('div');
        div.classList.add('gif', 'grid-item' /* , 'fade-in-transition' */);
        // div.style.opacity = '0';
        div.dataset.docId = '' + doc.id;
        div.middlewareHelper = this.middlewareHelper.get().create();
        this.map.set(doc.id, div);
        appendTo.append(div);
        this.lazyLoadQueue.observe({ div, load: noop });
        // let preloader = new ProgressivePreloader(div);
        wrapVideo({
            doc,
            container: div,
            lazyLoadQueue: null,
            noInfo: true,
            onlyPreview: true,
            middleware: div.middlewareHelper.get()
        });
    }
    delete(docId) {
        const div = this.map.get(docId);
        if (div) {
            div.remove();
            div.middlewareHelper.destroy();
            this.map.delete(docId);
        }
    }
}
