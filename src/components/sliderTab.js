var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import EventListenerBase from '@helpers/eventListenerBase';
import ListenerSetter from '@helpers/listenerSetter';
import { getMiddleware } from '@helpers/middleware';
import noop from '@helpers/noop';
import { i18n } from '@lib/langPack';
import ButtonIcon from '@components/buttonIcon';
import Scrollable from '@components/scrollable';
export default class SliderSuperTab {
    constructor(slider, destroyable) {
        this._constructor(slider, destroyable);
    }
    _constructor(slider, destroyable = true) {
        var _a;
        this.slider = slider;
        this.middlewareHelper = slider ? slider.getMiddleware().create() : getMiddleware();
        this.destroyable = destroyable;
        this.container = document.createElement('div');
        this.container.classList.add('tabs-tab', 'sidebar-slider-item');
        // * Header
        this.header = document.createElement('div');
        this.header.classList.add('sidebar-header');
        this.closeBtn = ButtonIcon('left sidebar-close-button', { noRipple: true });
        this.title = document.createElement('div');
        this.title.classList.add('sidebar-header__title');
        this.header.append(this.closeBtn, this.title);
        // * Content
        this.content = document.createElement('div');
        this.content.classList.add('sidebar-content');
        this.scrollable = new Scrollable(this.content, undefined, undefined, true);
        this.scrollable.attachBorderListeners(this.container);
        this.container.append(this.header, this.content);
        (_a = this.slider) === null || _a === void 0 ? void 0 : _a.addTab(this);
        this.listenerSetter = new ListenerSetter();
    }
    close() {
        return this.slider.closeTab(this);
    }
    open(...args) {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.init) {
                try {
                    const result = this.init(...args);
                    this.init = null;
                    if (result instanceof Promise) {
                        yield result;
                    }
                }
                catch (err) {
                    console.error('open tab error', err);
                }
            }
            this.slider.selectTab(this);
        });
    }
    init(...args) {
    }
    onOpen() { }
    onOpenAfterTimeout() { }
    onClose() { }
    onCloseAfterTimeout() {
        var _a, _b, _c;
        if (this.destroyable) { // ! WARNING, пока что это будет работать только с самой последней внутренней вкладкой !
            (_a = this.slider) === null || _a === void 0 ? void 0 : _a.deleteTab(this);
            this.container.remove();
            this.scrollable.destroy();
            (_b = this.listenerSetter) === null || _b === void 0 ? void 0 : _b.removeAll();
            (_c = this.middlewareHelper) === null || _c === void 0 ? void 0 : _c.destroy();
        }
    }
    setTitle(key) {
        this.title.replaceChildren(i18n(key));
    }
}
export class SliderSuperTabEventable extends SliderSuperTab {
    constructor(slider) {
        super(slider);
        this.eventListener = new EventListenerBase();
    }
    onClose() {
        // @ts-ignore
        this.eventListener.dispatchEvent('close');
    }
    onCloseAfterTimeout() {
        // @ts-ignore
        const results = this.eventListener.dispatchResultableEvent('destroy');
        // @ts-ignore
        this.eventListener.dispatchEvent('destroyAfter', Promise.all(results).then(noop, noop));
        this.eventListener.cleanup();
        return super.onCloseAfterTimeout();
    }
}
/* // @ts-ignore
interface SliderSuperEventsTab extends SliderSuperTab, EventListenerBase<{}> {
  superConstructor: (...args: any[]) => any;
}
class SliderSuperEventsTab implements SliderSuperEventsTab {
  constructor(slider: SidebarSlider) {
    this.superConstructor([slider, true]);
  }
}
applyMixins(SliderSuperEventsTab, [SliderSuperTab, EventListenerBase]);

(window as any).lol = SliderSuperEventsTab

export {SliderSuperEventsTab}; */
