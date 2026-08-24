import appDialogsManager from '@lib/appDialogsManager';
import { i18n } from '@lib/langPack';
import Section from '@components/section';
import { createMemo, createRoot, createSignal, Show } from 'solid-js';
import classNames from '@helpers/string/classNames';
import Scrollable from '@components/scrollable2';
export function createSearchGroup(options) {
    const { name, type, clearable = true, className, clickable = true, autonomous = true, onFound, noIcons, middleware, scrollableX } = options;
    const NameRight = (props) => {
        return (<span class="cursor-pointer hover-underline" onClick={props.onClick}>
        {props.children}
      </span>);
    };
    const [hide, setHide] = createSignal(true);
    const [showingMore, setShowingMore] = createSignal(false);
    const [showMoreClassName, setShowMoreClassName] = createSignal();
    const [_nameRight, setNameRight] = createSignal();
    const nameRight = createMemo(() => {
        const _ = _nameRight();
        if (_) {
            return NameRight(_);
        }
        const toggleClassName = showMoreClassName();
        if (!toggleClassName) {
            return;
        }
        return (<NameRight onClick={() => {
                setShowingMore((v) => !v);
            }}>
        {i18n(showingMore() ? 'Separator.ShowLess' : 'Separator.ShowMore')}
      </NameRight>);
    });
    const list = appDialogsManager.createChatList();
    let container;
    let nameEl;
    let placeholder;
    createRoot((dispose) => {
        <Section name={name} nameRef={(ref) => nameEl = ref} nameRight={nameRight()} class={classNames('search-group', 'search-group-' + type, className, hide() && 'hide', showMoreClassName() && !showingMore() && showMoreClassName(), scrollableX && 'search-group-with-scroll')} ref={(ref) => container = ref} innerClass="search-group-inner" contentProps={{
                class: 'search-group-content'
            }}>
      <Show when={scrollableX} fallback={list}>
        <Scrollable class="search-group-scrollable-x" axis="x">
          {list}
        </Scrollable>
      </Show>
    </Section>;
        middleware === null || middleware === void 0 ? void 0 : middleware.onClean(dispose);
    });
    if (clickable) {
        appDialogsManager.setListClickListener({
            list,
            onFound,
            withContext: undefined,
            autonomous
        });
    }
    const group = {
        container,
        list,
        nameEl,
        autonomous,
        noIcons,
        createPlaceholder: undefined,
        get placeholder() {
            return placeholder;
        },
        addPlaceholder(el) {
            group.removePlaceholder();
            placeholder = el;
            container.append(el);
        },
        removePlaceholder() {
            placeholder === null || placeholder === void 0 ? void 0 : placeholder.remove();
            placeholder = undefined;
        },
        clear() {
            setHide(true);
            group.removePlaceholder();
            if (clearable) {
                Array.from(list.children).forEach((el) => {
                    const dialogElement = el.dialogElement;
                    if (dialogElement)
                        dialogElement === null || dialogElement === void 0 ? void 0 : dialogElement.remove();
                    else
                        el.remove();
                });
            }
        },
        setActive() {
            setHide(false);
        },
        toggle() {
            if (list.childElementCount) {
                group.setActive();
            }
            else {
                group.clear();
            }
        },
        needShowMoreButton(toggleClassName = 'is-short-5') {
            setShowMoreClassName(toggleClassName);
        },
        setNameRight
    };
    return group;
}
