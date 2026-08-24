var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { resolveFirst } from '@solid-primitives/refs';
import { getOverlayRoot } from '@helpers/appWindow';
import { createEffect, createMemo, createRoot, createSignal, For, on, onCleanup, onMount, Show, splitProps } from 'solid-js';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import { IconTsx } from '@components/iconTsx';
import contextMenuController from '@helpers/contextMenuController';
import { doubleRaf, fastRafPromise } from '@helpers/schedulers';
import { I18nTsx } from '@helpers/solid/i18n';
import { i18n } from '@lib/langPack';
import Scrollable from '@components/scrollable2';
import LazyLoadQueue from '@components/lazyLoadQueue';
import SuperStickerRenderer from '@components/emoticonsDropdown/tabs/SuperStickerRenderer';
import rootScope from '@lib/rootScope';
import classNames from '@helpers/string/classNames';
import { positionMenuTrigger } from '@helpers/positionMenu';
export function ButtonMenuSelectText(props) {
    function content() {
        if (!props.highlight) {
            return props.text;
        }
        const { start, end } = props.highlight;
        const parts = [];
        if (start > 0) {
            parts.push(<span class="btn-menu-select-text-faded">
          {props.text.slice(0, start)}
        </span>);
        }
        parts.push(props.text.slice(start, end));
        if (end < props.text.length) {
            parts.push(<span class="btn-menu-select-text-faded">
          {props.text.slice(end)}
        </span>);
        }
        return parts;
    }
    return <>{content()}</>;
}
function ButtonMenuSelectInner(props) {
    const [search, setSearch] = createSignal('');
    const hasSearch = !!props.optionSearchText;
    const cleanForSearch = (text) => text.toLowerCase().replace(/[\s+/\\_-]/g, '').trim();
    const filteredOptions = createMemo(() => {
        const search$ = search();
        const options = props.options;
        if (search$ === '' || !hasSearch) {
            return options.map(option => ({
                option
            }));
        }
        const cleanSearch = cleanForSearch(search$);
        const results = [];
        for (const option of options) {
            const optionText = props.optionSearchText(option);
            const cleanOptionText = cleanForSearch(optionText);
            const cleanIndex = cleanOptionText.indexOf(cleanSearch);
            if (cleanIndex !== -1) {
                let searchIndex = 0;
                let optionIndex = 0;
                let matchStart = -1;
                while (searchIndex < cleanSearch.length && optionIndex < optionText.length) {
                    const cleanChar = cleanForSearch(optionText[optionIndex]);
                    if (cleanChar === cleanSearch[searchIndex]) {
                        if (matchStart === -1) {
                            matchStart = optionIndex;
                        }
                        searchIndex++;
                        if (searchIndex === cleanSearch.length) {
                            results.push({
                                option,
                                highlight: { start: matchStart, end: optionIndex + 1 }
                            });
                            break;
                        }
                    }
                    else if (matchStart !== -1) {
                        searchIndex = 0;
                        matchStart = -1;
                    }
                    optionIndex++;
                }
            }
        }
        return results;
    });
    const chosenKeys = createMemo(() => {
        const chosen$ = props.value;
        return new Set(chosen$.map(it => props.optionKey(it)));
    });
    let scrollable;
    const lazyLoadQueue = props.needStickerRenderer ? new LazyLoadQueue() : undefined;
    const stickerRenderer = props.needStickerRenderer ? new SuperStickerRenderer({
        regularLazyLoadQueue: lazyLoadQueue,
        group: 'none',
        managers: rootScope.managers,
        intersectionObserverInit: { root: scrollable },
        visibleRenderOptions: Object.assign({ play: false, width: 20, height: 20 }, props.stickerOptions),
        withLock: false
    }) : undefined;
    onCleanup(() => {
        stickerRenderer === null || stickerRenderer === void 0 ? void 0 : stickerRenderer.destroy();
        lazyLoadQueue === null || lazyLoadQueue === void 0 ? void 0 : lazyLoadQueue.clear();
    });
    let inputEl;
    onMount(() => doubleRaf().then(() => inputEl === null || inputEl === void 0 ? void 0 : inputEl.focus()));
    return (<div class={classNames('btn-menu', 'btn-menu-select', props.class)}>
      <Show when={hasSearch}>
        <div class="btn-menu-item btn-menu-search">
          <IconTsx icon="search" class="btn-menu-item-icon"/>
          <input type="text" class="btn-menu-item-input" placeholder={i18n('Search').textContent} value={search()} onInput={e => setSearch(e.currentTarget.value)} ref={inputEl}/>
        </div>
        <div class="btn-menu-search-delimiter"/>
      </Show>
      <div class="btn-menu-search-scrollable" style={{ height: `${10 + Math.min(1 + filteredOptions().length, 7.5) * 32}px` }}>
        <Scrollable axis="y" ref={scrollable}>
          <Show when={!props.single}>
            <div class="btn-menu-item" tabIndex="0" onClick={() => props.onValueChange(props.options)}>
              <IconTsx icon="checkround" class="btn-menu-item-icon"/>
              <I18nTsx class="btn-menu-item-text" key='SelectAll2'/>
            </div>
          </Show>
          <For each={filteredOptions()}>
            {filteredOption => {
            var _a;
            return (<div class="btn-menu-item" tabIndex="0" onClick={() => {
                    const optionKey = props.optionKey(filteredOption.option);
                    const wasChosen = chosenKeys().has(optionKey);
                    if (props.deselectAllOnFirstSelect && props.value.length === props.options.length) {
                        props.onValueChange([filteredOption.option]);
                        return;
                    }
                    if (wasChosen) {
                        props.onValueChange(props.value.filter(it => props.optionKey(it) !== optionKey));
                    }
                    else if (props.single) {
                        props.onValueChange([filteredOption.option]);
                    }
                    else {
                        props.onValueChange([...props.value, filteredOption.option]);
                    }
                }}>
                {props.renderOption({
                    option: filteredOption.option,
                    get chosen() {
                        return chosenKeys().has(props.optionKey(filteredOption.option));
                    },
                    stickerRenderer,
                    highlight: filteredOption.highlight,
                    optionText: (_a = props.optionSearchText) === null || _a === void 0 ? void 0 : _a.call(props, filteredOption.option)
                })}
              </div>);
        }}
          </For>
        </Scrollable>
      </div>
    </div>);
}
export function createButtonMenuSelect(props) {
    let dispose;
    let closeTimeout;
    let tempId = 0;
    let opened = false;
    function close() {
        if (opened) {
            contextMenuController.close();
            opened = false;
        }
    }
    function open(triggerEl) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (opened)
                return;
            dispose === null || dispose === void 0 ? void 0 : dispose();
            const _tempId = ++tempId;
            if (closeTimeout) {
                clearTimeout(closeTimeout);
                closeTimeout = undefined;
                return;
            }
            yield fastRafPromise();
            if (_tempId !== tempId)
                return;
            const el = createRoot((dispose_) => {
                dispose = dispose_;
                const [, innerProps] = splitProps(props, ['direction', 'onToggleMenu']);
                return <ButtonMenuSelectInner {...innerProps}/>;
            });
            const domEl = typeof el === 'function' ? el() : el;
            if (props.single) {
                attachClickEvent(domEl, close);
            }
            (_a = props.onToggleMenu) === null || _a === void 0 ? void 0 : _a.call(props, true);
            domEl.classList.add(props.direction);
            positionMenuTrigger(triggerEl, domEl, props.direction, { top: 8 });
            getOverlayRoot().append(domEl);
            yield fastRafPromise();
            contextMenuController.openBtnMenu(domEl, () => {
                var _a;
                ++tempId;
                clearTimeout(closeTimeout);
                closeTimeout = undefined;
                (_a = props.onToggleMenu) === null || _a === void 0 ? void 0 : _a.call(props, false);
                opened = false;
                closeTimeout = window.setTimeout(() => {
                    closeTimeout = undefined;
                    domEl.remove();
                    dispose === null || dispose === void 0 ? void 0 : dispose();
                }, 300);
            });
            opened = true;
        });
    }
    onCleanup(() => {
        dispose === null || dispose === void 0 ? void 0 : dispose();
    });
    return { open, close };
}
export function ButtonMenuSelect(props) {
    const children = resolveFirst(() => props.children, it => it instanceof HTMLElement);
    const { open } = createButtonMenuSelect(props);
    createEffect(on(children, (el) => {
        if (!el)
            return;
        const clean = attachClickEvent(el, (evt) => {
            if (evt.target.closest('.btn-menu'))
                return;
            open(el);
        });
        onCleanup(clean);
    }));
    return children();
}
