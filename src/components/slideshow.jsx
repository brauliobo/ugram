import { createEffect, createSignal, For, onCleanup, onMount, Show } from 'solid-js';
import SwipeHandler from '@components/swipeHandler';
import styles from '@components/slideshow.module.scss';
import classNames from '@helpers/string/classNames';
import { fastRaf } from '@helpers/schedulers';
import findUpClassName from '@helpers/dom/findUpClassName';
import { IconTsx } from '@components/iconTsx';
const SCALE = 1;
const TRANSLATE_TEMPLATE = 'translate({x}, 0)';
export default function Slideshow(props) {
    let container;
    let itemsContainer;
    let swipeHandler;
    const [index, setIndex] = createSignal(props.initialIndex || 0);
    const [isSwiping, setIsSwiping] = createSignal(false);
    const [noTransition, setNoTransition] = createSignal(false);
    const getCount = () => props.items.length;
    let width = 0, x = 0, lastDiffX = 0, minX = 0;
    onMount(() => {
        swipeHandler = new SwipeHandler({
            element: container,
            onSwipe: (xDiff, yDiff) => {
                xDiff *= -1;
                lastDiffX = xDiff;
                let lastX = x + xDiff * -SCALE;
                if (lastX > 0)
                    lastX = 0;
                else if (lastX < minX)
                    lastX = minX;
                itemsContainer.style.transform = TRANSLATE_TEMPLATE.replace('{x}', lastX + 'px');
                return false;
            },
            verifyTouchTarget: (e) => {
                if (getCount() <= 1)
                    return false;
                return true;
            },
            onFirstSwipe: () => {
                const rect = itemsContainer.getBoundingClientRect();
                width = rect.width;
                minX = -width * (getCount() - 1);
                x = rect.left - container.getBoundingClientRect().left;
                itemsContainer.style.transform = TRANSLATE_TEMPLATE.replace('{x}', x + 'px');
                setIsSwiping(true);
                setNoTransition(true);
                void itemsContainer.offsetLeft; // reflow
            },
            onReset: () => {
                const addIndex = Math.ceil(Math.abs(lastDiffX) / (width / SCALE)) * (lastDiffX >= 0 ? 1 : -1);
                setNoTransition(false);
                fastRaf(() => {
                    let newIndex = index() + addIndex;
                    if (newIndex < 0)
                        newIndex = 0;
                    if (newIndex >= getCount())
                        newIndex = getCount() - 1;
                    setIndex(newIndex);
                    setIsSwiping(false);
                });
            }
        });
    });
    onCleanup(() => {
        swipeHandler === null || swipeHandler === void 0 ? void 0 : swipeHandler.removeListeners();
    });
    createEffect(() => {
        if (props.activeIndex !== undefined && props.activeIndex !== index()) {
            setIndex(props.activeIndex);
        }
    });
    createEffect(() => {
        const i = index();
        if (itemsContainer) {
            itemsContainer.style.transform = TRANSLATE_TEMPLATE.replace('{x}', `${-i * 100}%`);
        }
    });
    const handleClick = (e) => {
        var _a;
        if (isSwiping())
            return;
        // Check if clicked buttons
        const target = e.target;
        if (findUpClassName(target, styles.Arrow))
            return;
        const rect = container.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const isLeft = x < (rect.width / 3);
        const isRight = x > (rect.width * 2 / 3);
        if (isLeft) {
            handlePrev(e);
        }
        else if (isRight) {
            handleNext(e);
        }
        else {
            (_a = props.onClick) === null || _a === void 0 ? void 0 : _a.call(props, index());
        }
    };
    const handlePrev = (e) => {
        var _a;
        e.stopPropagation();
        if (index() > 0) {
            const newIndex = index() - 1;
            setIndex(newIndex);
            (_a = props.onIndexChange) === null || _a === void 0 ? void 0 : _a.call(props, newIndex);
        }
    };
    const handleNext = (e) => {
        var _a;
        e.stopPropagation();
        if (index() < (getCount() - 1)) {
            const newIndex = index() + 1;
            setIndex(newIndex);
            (_a = props.onIndexChange) === null || _a === void 0 ? void 0 : _a.call(props, newIndex);
        }
    };
    return (<div ref={container} class={classNames(styles.Slideshow, isSwiping() && styles.IsSwiping, getCount() <= 1 && styles.IsSingle, noTransition() && styles.NoTransition, props.class)} onClick={handleClick}>
      <div ref={itemsContainer} class={styles.Items}>
        <For each={props.items}>{(item, i) => {
            var _a;
            return (<div class={styles.Item}>
            <Show when={Math.abs(i() - index()) < 5}>
              {(_a = props.children) === null || _a === void 0 ? void 0 : _a.call(props, item, i())}
            </Show>
          </div>);
        }}</For>
      </div>

      <div class={styles.Tabs}>
        <For each={new Array(getCount())}>{(_, i) => (<div class={classNames(styles.Tab, i() === index() && styles.Active)}/>)}</For>
      </div>

      <div class={classNames(styles.Arrow, styles.ArrowPrev)} onClick={handlePrev}>
        <IconTsx icon="avatarprevious" class={styles.ArrowIcon}/>
      </div>
      <div class={classNames(styles.Arrow, styles.ArrowNext)} onClick={handleNext}>
        <IconTsx icon="avatarnext" class={styles.ArrowIcon}/>
      </div>
    </div>);
}
