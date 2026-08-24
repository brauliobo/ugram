var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { batch, createEffect, createResource, createSignal, For, onCleanup, onMount, Show, useContext } from 'solid-js';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import { i18n } from '@lib/langPack';
import SuperStickerRenderer from '@components/emoticonsDropdown/tabs/SuperStickerRenderer';
import createMiddleware from '@helpers/solid/createMiddleware';
import LazyLoadQueue from '@components/lazyLoadQueue';
import { ScrollableX } from '@components/scrollable';
import { IconTsx } from '@components/iconTsx';
import Space from '@components/space';
import useNormalizePoint from '@components/mediaEditor/canvas/useNormalizePoint';
import { HistoryItem, useMediaEditorContext } from '@components/mediaEditor/context';
import { delay } from '@components/mediaEditor/utils';
import { TabContentContext } from '@components/mediaEditor/tabs/tabContent';
import { getStickerSetInputById } from '@lib/appManagers/utils/stickers/getStickerSetInput';
export default function StickersTab() {
    var _a;
    const { wrapStickerSetThumb, EmoticonsSearch } = useHotReloadGuard();
    const context = useMediaEditorContext();
    const { container, scrollAmount } = useContext(TabContentContext);
    const { managers, editorState, mediaState, actions } = context;
    const normalizePoint = useNormalizePoint();
    const [recentStickers] = createResource(() => managers.appStickersManager.getRecentStickersStickers());
    const [stickerSets] = createResource(() => managers.appStickersManager.getAllStickers());
    const [filteredStickers, setFilteredStickers] = createSignal();
    const [search, setSearch] = createSignal('');
    const [group, setGroup] = createSignal();
    const [activeSet, setActiveSet] = createSignal('recent');
    const [scrolling, setScrolling] = createSignal(false);
    const [intersectionObserver, setIntersectionObserver] = createSignal();
    const [recentLabel, setRecentLabel] = createSignal();
    const lazyLoadQueue = new LazyLoadQueue();
    const stickerRenderer = new SuperStickerRenderer({
        regularLazyLoadQueue: lazyLoadQueue,
        group: 'none',
        managers,
        intersectionObserverInit: { root: container() },
        withLock: false
    });
    onCleanup(() => {
        stickerRenderer.destroy();
        lazyLoadQueue.clear();
    });
    function onStickerSetThumbClick(id) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b;
            setActiveSet(String(id));
            setScrolling(true);
            (_b = (_a = container()) === null || _a === void 0 ? void 0 : _a.querySelector(`[data-set-id="${id}"]`)) === null || _b === void 0 ? void 0 : _b.scrollIntoView({
                behavior: 'smooth',
                block: 'start'
            });
            yield delay(1000);
            setScrolling(false);
        });
    }
    function StickerSetThumb(props) {
        let renderContainer;
        onMount(() => {
            const middleware = createMiddleware();
            wrapStickerSetThumb({
                container: renderContainer,
                group: 'none',
                autoplay: true,
                width: 30,
                height: 30,
                lazyLoadQueue,
                middleware: middleware.get(),
                set: props.set,
                managers,
                textColor: 'white'
            });
        });
        const isActive = () => String(props.set.id) === activeSet();
        return (<div ref={renderContainer} class="media-editor__stickers-set-thumb" classList={{
                'media-editor__stickers-set-thumb--active': isActive()
            }} onClick={() => onStickerSetThumbClick(String(props.set.id))}/>);
    }
    function Sticker(props) {
        let container;
        onMount(() => {
            stickerRenderer.renderSticker(props.doc, container);
            stickerRenderer.observeAnimated(container);
        });
        function onClick() {
            const id = context.resizableLayersSeed++;
            const transform = editorState.finalTransform;
            const newLayer = {
                id,
                position: normalizePoint([editorState.canvasSize[0] / 2, editorState.canvasSize[1] / 2]),
                rotation: -transform.rotation,
                scale: 1 / transform.scale,
                type: 'sticker',
                sticker: props.doc
            };
            batch(() => {
                mediaState.resizableLayers.push(newLayer);
                editorState.selectedResizableLayer = id;
                actions.pushToHistory({
                    path: ['resizableLayers', mediaState.resizableLayers.length - 1],
                    newValue: newLayer,
                    oldValue: HistoryItem.RemoveArrayItem,
                    findBy: {
                        id: newLayer.id
                    }
                });
            });
        }
        return <div ref={container} class="media-editor__stickers-grid-item" onClick={onClick}/>;
    }
    function StickerSetLabel(props) {
        let label;
        createEffect(() => {
            if (intersectionObserver()) {
                intersectionObserver().observe(label);
                onCleanup(() => {
                    var _a;
                    (_a = intersectionObserver()) === null || _a === void 0 ? void 0 : _a.unobserve(label);
                });
            }
        });
        return (<div ref={label} data-set-id={props.set.id} class="media-editor__label">
        {wrapEmojiText(props.set.title)}
      </div>);
    }
    function StickerSetSection(props) {
        const [stickers] = createResource(() => managers.appStickersManager.getStickerSet(getStickerSetInputById(props.set)));
        return (<Show when={stickers()}>
        <Space amount="16px"/>
        <StickerSetLabel set={props.set}/>
        <div class="media-editor__stickers-grid">
          <For each={stickers().documents}>{(doc) => <Sticker doc={doc}/>}</For>
        </div>
      </Show>);
    }
    function ThumbList() {
        var _a, _b;
        let thumbsListScrollable;
        onMount(() => {
            var _a;
            (_a = document.querySelector('.media-editor__tabs')) === null || _a === void 0 ? void 0 : _a.append(thumbsListScrollable);
            new ScrollableX(thumbsListScrollable);
        });
        onCleanup(() => {
            thumbsListScrollable.remove();
        });
        const visible = () => stickerSets() && !filteredStickers();
        <div class="media-editor__stickers-thumb-list-scrollable" classList={{
                'media-editor__stickers-thumb-list-scrollable--hidden': !visible(),
                'media-editor__stickers-thumb-list-scrollable--has-scroll': scrollAmount() > 8
            }} ref={thumbsListScrollable}>
      <div class="media-editor__stickers-thumb-list">
        <Show when={(_a = recentStickers()) === null || _a === void 0 ? void 0 : _a.length}>
          <div class="media-editor__stickers-recent-button" classList={{
                'media-editor__stickers-recent-button--active': activeSet() === 'recent'
            }} onClick={() => onStickerSetThumbClick('recent')}>
            <IconTsx icon="recent"/>
          </div>
        </Show>
        <For each={(_b = stickerSets()) === null || _b === void 0 ? void 0 : _b.sets}>{(set) => <StickerSetThumb set={set}/>}</For>
      </div>
    </div>;
        return <></>;
    }
    createEffect(() => {
        setIntersectionObserver(new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!scrolling() && entry.isIntersecting) {
                    const id = entry.target.dataset.setId;
                    if (id)
                        setActiveSet(id);
                }
            });
        }, {
            root: container(),
            rootMargin: `0px 0px -${container().clientHeight - 100}px 0px`
        }));
        onCleanup(() => {
            var _a;
            (_a = intersectionObserver()) === null || _a === void 0 ? void 0 : _a.disconnect();
        });
    });
    createEffect(() => {
        if (intersectionObserver() && recentLabel()) {
            intersectionObserver().observe(recentLabel());
            onCleanup(() => {
                var _a;
                (_a = intersectionObserver()) === null || _a === void 0 ? void 0 : _a.unobserve(recentLabel());
            });
        }
    });
    createEffect(() => __awaiter(this, void 0, void 0, function* () {
        if (search()) {
            setFilteredStickers(yield managers.appStickersManager.searchStickers(search()));
            return;
        }
        if (group()) {
            const g = group();
            if (g._ === 'emojiGroupPremium') {
                setFilteredStickers(yield managers.appStickersManager.getPremiumStickers());
                return;
            }
            setFilteredStickers(yield managers.appStickersManager.getStickersByEmoticon({
                emoticon: g.emoticons,
                includeServerStickers: true
            }));
            return;
        }
        if (!group() && !search()) {
            setFilteredStickers();
        }
    }));
    return (<>
      <ThumbList />

      <Space amount={filteredStickers() ? '0px' : '48px'}/>
      <Space amount="8px"/>

      <div class="media-editor__sticker-search">
        <EmoticonsSearch type="stickers" onValue={(value) => {
            setSearch(value);
        }} onGroup={(group) => {
            setGroup(group);
        }} categoryColor="white" animatedItemGroup="none"/>
      </div>

      {/* TODO: Favorties */}
      <Space amount="16px"/>

      <Show when={((_a = recentStickers()) === null || _a === void 0 ? void 0 : _a.length) > 0 && !filteredStickers()}>
        <div ref={setRecentLabel} class="media-editor__label" data-set-id="recent">
          {i18n('MediaEditor.RecentlyUsed')}
        </div>

        <div class="media-editor__stickers-grid">
          <For each={recentStickers()}>{(doc) => <Sticker doc={doc}/>}</For>
        </div>
      </Show>

      <Show when={filteredStickers()}>
        <div class="media-editor__stickers-grid">
          <For each={filteredStickers()}>{(doc) => <Sticker doc={doc}/>}</For>
        </div>
      </Show>

      <Show when={stickerSets() && !filteredStickers()}>
        <For each={stickerSets().sets}>{(set) => <StickerSetSection set={set}/>}</For>
      </Show>
    </>);
}
