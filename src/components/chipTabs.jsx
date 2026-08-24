var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createContext, createEffect, on, onCleanup, onMount, useContext } from 'solid-js';
import styles from '@components/chipTabs.module.scss';
import classNames from '@helpers/string/classNames';
import findUpClassName from '@helpers/dom/findUpClassName';
import { fastRaf } from '@helpers/schedulers';
import getVisibleRect from '@helpers/dom/getVisibleRect';
import Scrollable from '@components/scrollable2';
import fastSmoothScroll from '@helpers/fastSmoothScroll';
import createContextMenu from '@helpers/dom/createContextMenu';
import filterAsync from '../helpers/array/filterAsync';
const ChipTabsContext = createContext(null);
export function ChipTab(props) {
    const ctx = useContext(ChipTabsContext);
    onCleanup(() => fastRaf(ctx.updateCurrent));
    return (<div class={classNames(styles.chip, ctx.value === props.value && styles.active, props.class)} onClick={(event) => ctx.onClick(event, props.value)} data-value={props.value}>
      {props.children}
    </div>);
}
export function ChipTabs(props) {
    let scrollable;
    let chosenRef;
    function updateChosen(categoryEl, categoryRect) {
        const scrollableRect = scrollable.getBoundingClientRect();
        chosenRef.style.width = `${categoryRect.width}px`;
        chosenRef.style.left = `${categoryRect.left - scrollableRect.left + scrollable.scrollLeft}px`;
        const visibleRect = getVisibleRect(categoryEl, scrollable, false, categoryRect, undefined, true);
        if (!visibleRect || visibleRect.overflow.horizontal) {
            fastSmoothScroll({
                element: categoryEl,
                container: scrollable,
                position: 'center',
                axis: 'x'
            });
        }
    }
    function handleClick(event, value) {
        const result = props.onChange(value);
        if (result === false)
            return;
        const categoryEl = findUpClassName(event.target, styles.chip);
        fastRaf(() => {
            const categoryRect = categoryEl.getBoundingClientRect();
            updateChosen(categoryEl, categoryRect);
        });
    }
    let updatedOnce = false;
    function updateCurrent() {
        const categoryEl = scrollable.querySelector(`[data-value="${props.value}"]`);
        if (categoryEl) {
            const rect = categoryEl.getBoundingClientRect();
            if (rect.width === 0 && rect.height === 0)
                return;
            updateChosen(categoryEl, rect);
        }
        if (!updatedOnce) {
            chosenRef.classList.add(styles.animate);
            updatedOnce = true;
        }
    }
    createEffect(on(() => props.value, () => fastRaf(updateCurrent)));
    if (props.needIntersectionObserver) {
        onMount(() => {
            const observer = new IntersectionObserver((mutations) => {
                mutations.forEach((mutation) => {
                    if (mutation.isIntersecting) {
                        updateCurrent();
                        observer.disconnect();
                    }
                });
            }, {
                threshold: 1
            });
            observer.observe(scrollable.parentElement);
            onCleanup(() => observer.disconnect());
        });
    }
    if (props.contextMenuButtons) {
        let chosenElement;
        onMount(() => {
            createContextMenu({
                listenTo: scrollable,
                findElement: (event) => findUpClassName(event.target, styles.chip),
                onOpen: (event, target) => {
                    chosenElement = target;
                },
                buttons: [],
                filterButtons: () => __awaiter(this, void 0, void 0, function* () {
                    const buttons = yield props.contextMenuButtons(chosenElement.dataset.value);
                    return filterAsync(buttons, (button) => __awaiter(this, void 0, void 0, function* () {
                        var _a;
                        return (button === null || button === void 0 ? void 0 : button.verify) ? (_a = (yield button.verify())) !== null && _a !== void 0 ? _a : false : true;
                    }));
                })
            });
        });
    }
    return (<ChipTabsContext.Provider value={{
            get value() {
                return props.value;
            },
            onClick: handleClick,
            updateCurrent
        }}>
      <div class={classNames(props.class, styles.container, styles[props.view], props.view === 'primary' && styles.primary, props.center && styles.center)} ref={props.ref}>
        <Scrollable axis="x" ref={scrollable}>
          <div class={styles.chosen} ref={chosenRef}/>
          {props.children}
        </Scrollable>
      </div>
    </ChipTabsContext.Provider>);
}
