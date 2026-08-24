var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createContext, createEffect, createSignal, onCleanup, onMount } from 'solid-js';
import { doubleRaf } from '@helpers/schedulers';
import Scrollable from '@components/scrollable';
import { useMediaEditorContext } from '@components/mediaEditor/context';
import { delay } from '@components/mediaEditor/utils';
import { mediaEditorTabsOrder } from '@components/mediaEditor/tabs/tabs';
export const TabContentContext = createContext();
export default function TabContent(props) {
    const { editorState } = useMediaEditorContext();
    const [container, setContainer] = createSignal();
    const [scrollAmount, setScrollAmount] = createSignal(0);
    let prevElement;
    let prevTab = editorState.currentTab;
    let scrollable;
    createEffect(() => __awaiter(this, void 0, void 0, function* () {
        if (prevTab === editorState.currentTab)
            return;
        const toRight = mediaEditorTabsOrder.indexOf(editorState.currentTab) > mediaEditorTabsOrder.indexOf(prevTab);
        prevTab = editorState.currentTab;
        scrollable.destroy();
        const newElement = (<div>
        <div class="media-editor__tab-content-scrollable-content">
          <TabContentContext.Provider value={{ container, scrollAmount }}>
            {props.tabs[editorState.currentTab]()}
          </TabContentContext.Provider>
        </div>
      </div>);
        setScrollable(newElement);
        const cls = (element, action, modifier) => element.classList[action]('media-editor__tab-content--' + modifier);
        cls(prevElement, 'add', 'exit');
        if (toRight) {
            cls(newElement, 'add', 'go-right');
            container().append(newElement);
            yield doubleRaf();
            cls(prevElement, 'add', 'go-left');
            cls(newElement, 'remove', 'go-right');
        }
        else {
            cls(newElement, 'add', 'go-left');
            container().append(newElement);
            yield doubleRaf();
            cls(prevElement, 'add', 'go-right');
            cls(newElement, 'remove', 'go-left');
        }
        yield delay(200);
        prevElement.remove();
        prevElement = newElement;
    }));
    const initialTab = props.tabs[editorState.currentTab]();
    function setScrollable(element) {
        // TODO: Scrollable thumb not showing
        scrollable = new Scrollable(element);
        scrollable.setListeners();
        scrollable.container.addEventListener('scroll', () => {
            props.onScroll();
            setScrollAmount(scrollable.container.scrollTop);
        });
    }
    onMount(() => {
        setScrollable(prevElement);
    });
    onCleanup(() => {
        scrollable.destroy();
    });
    return (<div ref={(el) => {
            setContainer(el);
            props.onContainer(el);
        }} class="media-editor__tab-content">
      <div ref={prevElement}>
        <div class="media-editor__tab-content-scrollable-content">
          <TabContentContext.Provider value={{ container, scrollAmount }}>{initialTab}</TabContentContext.Provider>
        </div>
      </div>
    </div>);
}
