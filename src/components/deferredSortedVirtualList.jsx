import { createSignal, createMemo, createRenderEffect, Show, createEffect, createRoot, batch, untrack, onCleanup, createComputed, on } from 'solid-js';
import LoadingDialogSkeleton from '@components/loadingDialogSkeleton';
import VerticalVirtualList from '@components/verticalVirtualList';
import styles from '@components/deferredSortedVirtualList.module.scss';
const EXTRA_ITEMS_TO_KEEP = 50;
/**
 * How far the reveal threshold jumps once a batch of loaded-but-hidden rows is ready.
 *
 * Reveal used to advance to (lowest queued index + 1), which let through exactly ONE row
 * per timer: a window of N rows needed N serial ~8ms hops, and every hop is a `setTimeout`,
 * so a main thread busy with scrolling stretches them and the tail of the window keeps
 * showing skeletons for up to a second even though the dialogs are already in memory.
 * The whole ready batch can go at once — the single tick still keeps rows from popping in
 * on the same frame they arrive.
 */
export function getNextRevealIdx(queued) {
    let max = -1;
    for (const idx of queued) {
        if (idx > max)
            max = idx;
    }
    return max < 0 ? null : max + 1;
}
export const createDeferredSortedVirtualList = (args) => createRoot(dispose => {
    const { scrollable, getItemElement, onItemUnmount, onItemDiscard, onListShrinked, requestItemForIdx, sortWith, itemSize, onListLengthChange, noAvatar, extraPaddingBottom = 8 } = args;
    const [items, setItems] = createSignal([]);
    const [pinnedItems, setPinnedItems] = createSignal([]);
    const [totalCount, setTotalCount] = createSignal(0);
    const [wasAtLeastOnceFetched, setWasAtLeastOnceFetched] = createSignal(false);
    const [revealIdx, setRevealIdx] = createSignal(Infinity);
    const [blockedAnimationCount, setBlockedAnimationCount] = createSignal(0);
    const blockedAnimationCallbacks = new Set();
    const [visibleItems, setVisibleItems] = createSignal(new Set(), { equals: false });
    // const scrollableSize = useElementSize(() => scrollable);
    const sortedItems = createMemo(() => items().slice().sort((a, b) => sortWith(a.index, b.index)));
    const itemsMap = createMemo(() => new Map([...pinnedItems(), ...items()].map(item => [item.id, item.value])));
    const fullItems = createMemo(() => {
        // if(!wasAtLeastOnceFetched()) return new Array((scrollableSize.height + itemSize - 1) / itemSize | 0).fill(null);
        const realItems = [...pinnedItems(), ...sortedItems()];
        return new Array(Math.max(totalCount() + pinnedItems().length, realItems.length))
            .fill(null)
            .map((_, idx) => realItems[idx] || null);
    });
    const itemsLength = createMemo(() => items().length);
    createEffect(() => {
        if (!wasAtLeastOnceFetched())
            return;
        itemsLength();
        untrack(() => onListLengthChange === null || onListLengthChange === void 0 ? void 0 : onListLengthChange());
    });
    createComputed(on(wasAtLeastOnceFetched, () => {
        if (!wasAtLeastOnceFetched())
            return;
        setRevealIdx(items().length);
    }));
    // * Re-adding an id replaces the value behind it, so the previous one is dropped for good - unless
    // * it is the very same object being re-added, which is the common no-op case
    const replacedBy = (previous, newItems) => {
        const values = new Map(newItems.map(item => [item.id, item.value]));
        return previous.filter(item => values.has(item.id) && values.get(item.id) !== item.value);
    };
    const addItems = (newItems) => {
        if (!newItems.length)
            return;
        const ids = new Set(newItems.map(item => item.id));
        const replaced = replacedBy(items(), newItems);
        setItems(prev => [
            ...prev.filter(item => !ids.has(item.id)),
            ...newItems
        ]);
        discard(replaced);
    };
    const addPinnedItems = (newItems) => {
        if (!newItems.length)
            return;
        const ids = new Set(newItems.map(item => item.id));
        const replaced = replacedBy(pinnedItems(), newItems);
        setPinnedItems(prev => [
            ...prev.filter(item => !ids.has(item.id)),
            ...newItems
        ]);
        discard(replaced);
    };
    /**
     * Doesn't replace if already pinned
     */
    const ensurePinnedItems = (newItems) => {
        if (!newItems.length)
            return;
        setPinnedItems(prev => {
            const ids = new Set(prev.map(item => item.id));
            return [
                ...prev,
                ...newItems.filter(item => !ids.has(item.id))
            ];
        });
    };
    const discard = (discarded) => {
        if (!onItemDiscard)
            return;
        for (const item of discarded)
            onItemDiscard(item.value);
    };
    // * Both bail before writing when the id is not theirs: the setter would hand back a fresh array
    // * either way, invalidating the signal and every memo over it (itemsMap, the rendered list) for a
    // * removal that did not happen. delete() calls both on every key, so one of them always misses.
    const removePinnedItem = (id) => {
        const discarded = pinnedItems().filter(item => id === item.id);
        if (!discarded.length)
            return false;
        setPinnedItems(prev => prev.filter(item => id !== item.id));
        discard(discarded);
        return true;
    };
    // * Reports what it actually removed. It used to answer from itemsMap(), which merges the pinned
    // * collection in, so a pinned id got a truthy answer from a call that removed nothing.
    const removeItem = (id) => {
        const discarded = items().filter(item => id === item.id);
        if (!discarded.length)
            return false;
        setItems(prev => prev.filter(item => id !== item.id));
        discard(discarded);
        return true;
    };
    const updateItem = (id, index) => {
        setItems(prev => {
            const foundItem = prev.find(item => item.id === id);
            if (foundItem)
                foundItem.index = index; // we're not spreading here as we want to keep the same object reference for the animation to trigger
            return [...prev];
        });
    };
    const has = (id) => {
        return itemsMap().has(id);
    };
    const get = (id) => {
        return itemsMap().get(id);
    };
    const clear = () => {
        const discarded = [...pinnedItems(), ...items()];
        batch(() => {
            setItems([]);
            setPinnedItems([]);
            setTotalCount(0);
            setWasAtLeastOnceFetched(false);
            setRevealIdx(Infinity);
            blockedAnimationCallbacks.clear();
            setBlockedAnimationCount(0);
        });
        discard(discarded);
        // onListLengthChange?.();
    };
    let list;
    const InnerItem = (props) => {
        const element = createMemo(() => {
            const element = getItemElement(props.value, props.id);
            element === null || element === void 0 ? void 0 : element.classList.add(styles.Item);
            onCleanup(() => {
                onItemUnmount === null || onItemUnmount === void 0 ? void 0 : onItemUnmount(props.value);
            });
            return element;
        });
        createRenderEffect(() => {
            var _a;
            (_a = element()) === null || _a === void 0 ? void 0 : _a.style.setProperty('top', props.top + 'px');
        });
        createEffect(() => {
            var _a, _b;
            if (props.animating)
                (_a = element()) === null || _a === void 0 ? void 0 : _a.style.setProperty('--background', /* 'red' */ 'var(--surface-color)');
            else
                (_b = element()) === null || _b === void 0 ? void 0 : _b.style.removeProperty('--background');
        });
        return <>{element()}</>;
    };
    const [queuedToBeRevealed, setQueuedToBeRevealed] = createSignal([]);
    const nextRevealIdx = createMemo(() => getNextRevealIdx(queuedToBeRevealed()));
    createEffect(() => {
        const next = nextRevealIdx();
        if (next === null)
            return;
        const timeout = self.setTimeout(() => {
            batch(() => {
                setRevealIdx(prev => Math.max(next, prev));
                setQueuedToBeRevealed(prev => prev.filter(n => next <= n));
            });
        }, 1000 / 60 / 2);
        onCleanup(() => {
            self.clearTimeout(timeout);
        });
    });
    function checkShrink(visibleItems, itemsLength) {
        const maxVisible = Math.max(0, ...Array.from(visibleItems.values()));
        const toKeep = maxVisible - pinnedItems().length + EXTRA_ITEMS_TO_KEEP;
        if (itemsLength > toKeep) {
            // The trimmed tail is dropped for good - hand it to the owner before it goes out of reach
            const discarded = sortedItems().slice(toKeep);
            batch(() => {
                // Should be sortedItems() here, because the updated cursor is based on the last item from the list, and might skip a few dialogs if wasn't set the right cursor
                setItems(sortedItems().slice(0, toKeep));
                setRevealIdx(toKeep);
            });
            discard(discarded);
            onListShrinked();
        }
    }
    function blockAnimation() {
        setBlockedAnimationCount(prev => prev + 1);
        const ref = {};
        blockedAnimationCallbacks.add(ref);
        return () => {
            if (blockedAnimationCallbacks.has(ref)) {
                blockedAnimationCallbacks.delete(ref);
                setBlockedAnimationCount(prev => Math.max(0, prev - 1));
            }
        };
    }
    let shrinkTimeout;
    let shrinkMovedSinceScheduled = false;
    // Wait for a tick in which nothing moved before shrinking, so the list is never cut
    // out from under a scroll that is still running. `visibleItems` is written on EVERY
    // row mount and unmount, though, and re-arming the timer on each of those churned a
    // clearTimeout + setTimeout pair per row; one pending timer that re-checks on each
    // tick debounces exactly the same way for a fraction of the timer traffic.
    const scheduleShrink = () => {
        shrinkTimeout = self.setTimeout(() => {
            if (shrinkMovedSinceScheduled) {
                shrinkMovedSinceScheduled = false;
                scheduleShrink();
                return;
            }
            shrinkTimeout = undefined;
            checkShrink(visibleItems(), itemsLength());
        }, 0);
    };
    createEffect(on(visibleItems, () => {
        if (shrinkTimeout !== undefined) {
            shrinkMovedSinceScheduled = true;
            return;
        }
        shrinkMovedSinceScheduled = false;
        scheduleShrink();
    }));
    <VerticalVirtualList ref={list} itemHeight={itemSize} list={fullItems()} forceHostHeight={!wasAtLeastOnceFetched()} animate={blockedAnimationCount() === 0} ListItem={(props) => {
            var _a, _b;
            const isRevealed = createMemo(() => props.idx < revealIdx());
            const canShow = createMemo(() => props.item && isRevealed());
            createEffect(() => {
                if (!props.item || isRevealed())
                    return;
                const idx = props.idx;
                setQueuedToBeRevealed(prev => [...prev, idx]);
                onCleanup(() => {
                    setQueuedToBeRevealed(prev => prev.filter(n => n !== idx));
                });
            });
            createEffect(() => {
                if (canShow())
                    return;
                requestItemForIdx(props.idx - pinnedItems().length, items().length);
            });
            createComputed(() => {
                const idx = props.idx;
                setVisibleItems(prev => prev.add(idx));
                onCleanup(() => {
                    setVisibleItems(prev => {
                        prev.delete(idx);
                        return prev;
                    });
                });
            });
            return (<Show when={canShow()} fallback={<LoadingDialogSkeleton class={styles.Item} style={{ top: props.top + 'px' }} seed={props.idx} size={itemSize} noAvatar={noAvatar}/>}>
          <InnerItem id={(_a = props.item) === null || _a === void 0 ? void 0 : _a.id} value={(_b = props.item) === null || _b === void 0 ? void 0 : _b.value} top={props.top} animating={props.animating}/>
        </Show>);
        }} scrollableHost={scrollable} thresholdPadding={72 * 4} extraPaddingBottom={extraPaddingBottom} // 0.5rem
    />;
    return {
        dispose: () => {
            const discarded = [...pinnedItems(), ...items()];
            dispose();
            discard(discarded);
        },
        list,
        setTotalCount,
        sortedItems,
        itemsLength,
        addItems,
        addPinnedItems,
        ensurePinnedItems,
        removePinnedItem,
        updateItem,
        removeItem,
        setWasAtLeastOnceFetched,
        blockAnimation,
        clear,
        has,
        get,
        getAll: () => itemsMap()
    };
});
