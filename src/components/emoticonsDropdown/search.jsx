import { createEffect, createSignal, onCleanup, For, on } from 'solid-js';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import placeCaretAtEnd from '@helpers/dom/placeCaretAtEnd';
import fastSmoothScroll, { fastSmoothScrollToStart } from '@helpers/fastSmoothScroll';
import createMiddleware from '@helpers/solid/createMiddleware';
import rootScope from '@lib/rootScope';
import InputSearch from '@components/inputSearch';
import Scrollable from '@components/scrollable2';
import wrapSticker from '@components/wrappers/sticker';
/* @refresh reload */
function addSearchCategories(props) {
    const { inputSearch } = props;
    const [emojiGroups, setEmojiGroups] = createSignal([]);
    const [selected, setSelected] = createSignal();
    const [scrolled, setScrolled] = createSignal(false);
    const onEmojiGroupClick = (group, e) => {
        setSelected(group);
        fastSmoothScroll({
            container: scrollableContainer,
            element: e.target,
            position: 'center',
            axis: 'x'
        });
    };
    const EmojiGroup = ({ group, document }) => {
        if (props.type !== 'stickers' && group._ === 'emojiGroupPremium') {
            return;
        }
        let element, stickerContainer;
        const ret = (<div ref={element} class="emoticons-search-input-category" classList={{ active: selected() === group }} title={group.title} onClick={[onEmojiGroupClick, group]}>
        <div ref={stickerContainer} class="emoticons-search-input-category-sticker"></div>
      </div>);
        wrapSticker({
            doc: document,
            div: stickerContainer,
            width: 24,
            height: 24,
            group: props.animatedItemGroup,
            play: true,
            middleware: createMiddleware().get(),
            textColor: props.color
        });
        return ret;
    };
    let scrollableContainer;
    const scrollable = (<Scrollable axis="x" ref={(el) => {
            scrollableContainer = el;
            el.addEventListener('click', (e) => {
                if (e.target === inputSearch.currentPlaceholder) {
                    placeCaretAtEnd(inputSearch.input, true, true);
                }
            });
        }} class="emoticons-search-input-scrollable" classList={{ 'is-searching': props.searching(), 'is-scrolled': scrolled() }} onScroll={() => {
            setScrolled(scrollableContainer.scrollLeft > 0);
        }}>
      {inputSearch.currentPlaceholder}
      <div class="emoticons-search-input-categories">
        <For each={emojiGroups()}>{EmojiGroup}</For>
      </div>
    </Scrollable>);
    inputSearch.input.after(scrollableContainer);
    inputSearch.currentPlaceholder.classList.remove('will-animate');
    const arrowButton = inputSearch.createButtonIcon('arrow_prev', 'will-animate', 'emoticons-search-input-arrow');
    inputSearch.searchIcon.classList.add('will-animate');
    inputSearch.searchIcon.after(arrowButton);
    const detachClickEvent = attachClickEvent(arrowButton, () => {
        setSelected();
    });
    onCleanup(detachClickEvent);
    createEffect(() => {
        arrowButton.classList.toggle('is-hiding', !selected());
        inputSearch.searchIcon.classList.toggle('is-hiding', !!selected());
    });
    createEffect(() => {
        if (props.searching()) {
            setSelected();
        }
    });
    createEffect(on(selected, (selected) => {
        props.onGroup(selected);
        if (!selected) {
            fastSmoothScrollToStart(scrollableContainer, 'x');
        }
    }, { defer: true }));
    rootScope.managers.appEmojiManager.getEmojiGroups(props.type === 'stickers' ? 'stickers' : 'esg').then(setEmojiGroups);
}
export default function EmoticonsSearch(props) {
    var _a;
    const [searching, setSearching] = createSignal(false);
    const [debounced, setDebounced] = createSignal(false);
    const inputSearch = new InputSearch({
        placeholder: props.placeholder || 'Search',
        onChange: (value) => {
            value = value.trim();
            setSearching(!!value);
            props.onValue(value);
        },
        onFocusChange: props.onFocusChange,
        onDebounce: setDebounced,
        noBorder: true,
        noFocusEffect: true,
        debounceTime: (_a = props.debounceTime) !== null && _a !== void 0 ? _a : 0,
        verifyDebounce: props.verifyDebounce
    });
    inputSearch.container.classList.add('emoticons-search-input-container');
    inputSearch.input.classList.add('emoticons-search-input');
    onCleanup(() => {
        inputSearch.remove();
    });
    if (props.loading) {
        createEffect(() => {
            inputSearch.toggleLoading(debounced() || props.loading());
        });
    }
    if (props.onGroup) {
        addSearchCategories({
            type: props.type,
            searching,
            inputSearch,
            onGroup: props.onGroup,
            animatedItemGroup: props.animatedItemGroup,
            color: props.categoryColor
        });
    }
    return (<>
      {inputSearch.container}
    </>);
}
