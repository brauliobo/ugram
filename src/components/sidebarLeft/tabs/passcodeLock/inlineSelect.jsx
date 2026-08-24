var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createEffect, createMemo, createSelector, createSignal, For, onCleanup, onMount } from 'solid-js';
import { Portal } from 'solid-js/web';
import { Transition } from 'solid-transition-group';
import { animateValue, simpleEasing } from '@helpers/animateValue';
import { keepMe } from '@helpers/keepMe';
import ListenerSetter from '@helpers/listenerSetter';
import ripple from '@components/ripple';
import styles from '@components/sidebarLeft/tabs/passcodeLock/inlineSelect.module.scss';
keepMe(ripple);
const InlineSelect = (props) => {
    let valueEl;
    const value = createMemo(() => { var _a; return (_a = props.options.find((option) => option.value === props.value)) === null || _a === void 0 ? void 0 : _a.label; });
    const [valueLabel, setValueLabel] = createSignal(); // Doesn't work without intermediary signal
    createEffect(() => {
        setValueLabel(value()());
    });
    const isSelected = createSelector(() => props.value);
    const [selectEl, setSelectEl] = createSignal();
    onMount(() => {
        const listenerSetter = new ListenerSetter();
        listenerSetter.add(window)('resize', () => {
            var _a;
            if (props.isOpen)
                (_a = props.onClose) === null || _a === void 0 ? void 0 : _a.call(props);
        });
        onCleanup(() => {
            listenerSetter.removeAll();
        });
    });
    const onEnter = (el, done) => {
        const selectEl = el.firstElementChild;
        const selectOptionEl = selectEl.querySelector(`.${styles.selected}`);
        if (!selectOptionEl || !selectEl) {
            // done();
            return;
        }
        const valueRect = valueEl.getBoundingClientRect();
        const selectRect = selectEl.getBoundingClientRect();
        const selectedOptionRect = selectOptionEl.getBoundingClientRect();
        const optionTop = selectedOptionRect.top - selectRect.top;
        const optionBottom = optionTop + selectedOptionRect.height;
        const distToOptionCenter = optionTop + selectedOptionRect.height / 2;
        const x = valueRect.left + valueRect.width / 2;
        let y = valueRect.top + valueRect.height / 2 - distToOptionCenter;
        const isOverflowing = y + selectRect.height > window.innerHeight || y < 0;
        if (isOverflowing) {
            y +=
                Math.max(0, -y) +
                    Math.min(0, window.innerHeight - (y + selectRect.height));
        }
        selectEl.style.setProperty('--x', '' + x);
        selectEl.style.setProperty('--y', '' + y);
        selectEl.animate({ opacity: [0, 1] }, { duration: 120 }).finished.then(() => {
            if (isOverflowing)
                done();
        });
        if (isOverflowing)
            return;
        const maxDist = Math.max(optionTop, selectRect.height - optionBottom);
        const getPath = (dist) => `polygon(0% ${optionTop - dist}px, 100% ${optionTop - dist}px, 100% ${optionBottom + dist}px, 0px ${optionBottom + dist}px)`;
        animateValue(0, maxDist, 400, (dist) => {
            selectEl.style.setProperty('clip-path', getPath(dist));
        }, {
            easing: simpleEasing,
            onEnd: () => {
                selectEl.style.removeProperty('clip-path');
                done();
            }
        });
    };
    const onExit = (el, done) => __awaiter(void 0, void 0, void 0, function* () {
        const selectEl = el.firstElementChild;
        yield selectEl.animate({ opacity: [1, 0] }, { duration: 120 }).finished;
        done();
    });
    const onMouseMove = (e) => {
        var _a;
        const toCheck = [props.parent, selectEl()];
        if (!toCheck.every(Boolean))
            return;
        const isOutside = toCheck.every((el) => {
            const rect = el.getBoundingClientRect();
            const max = Math.max(rect.left - e.clientX, e.clientX - rect.right, rect.top - e.clientY, e.clientY - rect.bottom);
            return max > 100;
        });
        if (isOutside) {
            (_a = props.onClose) === null || _a === void 0 ? void 0 : _a.call(props);
        }
    };
    return (<>
      <div ref={valueEl} class={styles.Value}>
        {valueLabel()}
      </div>

      <Portal>
        <Transition appear onEnter={onEnter} onExit={onExit}>
          {props.isOpen && (<div class={styles.Overlay} onClick={(e) => {
                var _a;
                e.stopPropagation();
                (_a = props.onClose) === null || _a === void 0 ? void 0 : _a.call(props);
            }} onMouseMove={onMouseMove}>
              <div class={styles.SelectClip}>
                <div class={styles.Select} ref={setSelectEl}>
                  <For each={props.options}>
                    {(option) => (<div use:ripple class={styles.Option} classList={{
                    [styles.selected]: isSelected(option.value)
                }} onClick={[props.onChange, option.value]}>
                        <span>{option.label()}</span>
                      </div>)}
                  </For>
                </div>
              </div>
            </div>)}
        </Transition>
      </Portal>
    </>);
};
export default InlineSelect;
