<script setup vapor>
import {computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch} from 'vue';
import {IS_MOBILE} from '@environment/userAgent';
import {getMiddleware} from '@helpers/middleware';
import {TGICO_CLASS} from '@helpers/tgico';
import I18n from '@lib/langPack';
import appNavigationController from '@components/appNavigationController';
import {getIconContent} from '@components/icon';
import extractEmojiFromFilterTitle from '@components/sidebarLeft/foldersSidebarContent/extractEmojiFromFilterTitle';
import FolderAnimatedIcon from '@components/sidebarLeft/foldersSidebarContent/FolderAnimatedIcon.vue';
import {getIconForFilter} from '@components/sidebarLeft/foldersSidebarContent/utils';
import kindaFuzzyFinder from '@components/addToFolderDropdownMenu/kindaFuzzyFinder';
import {
  applyHighlightTextNodes,
  MIN_FUZZY_SCORE,
  useInputKeydown,
  useToggleDialogInFilter,
  useTooltipHint
} from '@components/addToFolderDropdownMenu/hooks';
import styles from '@components/addToFolderDropdownMenu/styles.module.scss';
import {wrapFolderTitleInSpan} from '@components/addToFolderDropdownMenu/utils';

const MAX_VISIBLE_SCROLL_ITEMS = 6;
const HAVE_SCROLL_WHEN_ABOVE = 8;

const props = defineProps({
  hostElement: {type: Object, required: true},
  initialProps: {type: Object, default: () => ({})}
});

const state = reactive({
  dialog: props.initialProps?.dialog,
  filters: props.initialProps?.filters || [],
  currentFilter: props.initialProps?.currentFilter,
  onNewDialog: props.initialProps?.onNewDialog,
  onCleanup: props.initialProps?.onCleanup
});

const search = ref('');
const selected = ref(undefined);
const failedIconIds = reactive(new Set());
const inputRef = ref(null);
const labelRef = ref(null);
const infoIconRef = ref(null);

const titleSlots = new Map();
const itemElements = new Map();
let highlightCleanups = [];
let focusTimer;
let middlewareHelper = getMiddleware();

const isInFilter = (filter) => !!state.dialog?.[`index_${filter.localId}`];
const renderAsScrollable = computed(() => (state.filters?.length || 0) > HAVE_SCROLL_WHEN_ABOVE);

const folderEntries = computed(() => {
  middlewareHelper.destroy();
  middlewareHelper = getMiddleware();
  const middleware = middlewareHelper.get();

  return (state.filters || []).map((filter) => {
    const extracted = extractEmojiFromFilterTitle(filter.title);
    const {span, charSpansGroups} = wrapFolderTitleInSpan(extracted.text, middleware);
    span.classList.add(styles.ItemLabelText);
    return {
      filter,
      docId: extracted.docId,
      emoji: extracted.emoji,
      fallbackIcon: getIconForFilter(filter),
      dontAnimate: !!filter.pFlags?.title_noanimate,
      textContent: span.textContent || '',
      span,
      charSpansGroups
    };
  });
});

const searchableResult = computed(() => {
  const entries = folderEntries.value;
  if(!search.value) {
    return {
      folders: entries.map((entry) => ({entry, hidden: false, found: null})),
      visibleFoldersCount: entries.length
    };
  }

  const fuzzied = entries.map((entry) => ({
    finderResult: kindaFuzzyFinder(entry.textContent, search.value),
    entry
  }));

  fuzzied.sort(
    ({finderResult: {found: found1, score: score1}}, {finderResult: {found: found2, score: score2}}) =>
      score1 === score2 ? (found1[0] || 0) - (found2[0] || 0) : score2 - score1
  );

  let visibleFoldersCount = 0;
  const folders = fuzzied.map(({entry, finderResult}) => {
    const visible = finderResult.score >= MIN_FUZZY_SCORE;
    if(visible) {
      visibleFoldersCount++;
    }
    return {
      entry,
      hidden: !visible,
      found: visible ? finderResult.found : null
    };
  });

  return {folders, visibleFoldersCount};
});

const selectedFilter = computed(() => {
  if(typeof selected.value !== 'number') {
    return undefined;
  }
  return searchableResult.value.folders[selected.value]?.entry.filter;
});

const isSelected = (filterId) => selectedFilter.value?.id === filterId;

const toggleDialogInFilter = useToggleDialogInFilter({
  dialog: () => state.dialog,
  onNewDialog: (newDialog) => {
    state.dialog = newDialog;
    state.onNewDialog?.(newDialog);
  },
  isInFilter
});

const {showHint, closeAndDisableTooltip, cleanup: cleanupTooltip} = useTooltipHint({
  pivot: () => infoIconRef.value
});

const onInputKeyDown = useInputKeydown({
  search: () => search.value,
  setSearch: (value) => {
    search.value = value;
  },
  selected: () => selected.value,
  setSelected: (updater) => {
    selected.value = typeof updater === 'function' ? updater(selected.value) : updater;
  },
  selectedFilter: () => selectedFilter.value,
  currentFilter: () => state.currentFilter?.(),
  onToggle: toggleDialogInFilter,
  visibleFoldersCount: () => searchableResult.value.visibleFoldersCount
});

const emptySearchText = computed(() => I18n.format('AddToFolderEmptySearchResult', true));
const searchLabelText = computed(() => I18n.format('AddToFolderSearch', true));

function clearHighlights() {
  highlightCleanups.forEach((fn) => fn());
  highlightCleanups = [];
}

function syncTitleNodes() {
  clearHighlights();
  for(const item of searchableResult.value.folders) {
    const slotEl = titleSlots.get(item.entry.filter.id);
    if(slotEl && slotEl.firstChild !== item.entry.span) {
      slotEl.replaceChildren(item.entry.span);
    }
    if(item.found) {
      highlightCleanups.push(applyHighlightTextNodes(item.entry.charSpansGroups, item.found));
    }
  }
}

function setTitleSlot(filterId, el) {
  if(el) {
    titleSlots.set(filterId, el);
    const match = searchableResult.value.folders.find((item) => item.entry.filter.id === filterId);
    if(match && el.firstChild !== match.entry.span) {
      el.replaceChildren(match.entry.span);
    }
  } else {
    titleSlots.delete(filterId);
  }
}

function setItemRef(filterId, el) {
  if(el) {
    itemElements.set(filterId, el);
  } else {
    itemElements.delete(filterId);
  }
}

function makeTitleSlotRef(filterId) {
  return (el) => setTitleSlot(filterId, el);
}

function makeItemRef(filterId) {
  return (el) => setItemRef(filterId, el);
}

function onItemClick(event, filter) {
  if(event.shiftKey && state.currentFilter?.() !== filter.id) {
    event.stopPropagation();
  }
  void toggleDialogInFilter(filter);
}

function onIconFail(filterId) {
  failedIconIds.add(filterId);
}

function onSearchInput(event) {
  search.value = event.target.value;
}

function onInputBlur(event) {
  event.target.focus();
}

function updateProps(nextProps) {
  if(!nextProps) {
    return;
  }
  Object.assign(state, nextProps);
}

watch(search, (value) => {
  selected.value = value ? 0 : undefined;
});

watch(searchableResult, () => {
  void nextTick(syncTitleNodes);
}, {immediate: true});

watch(selected, (value) => {
  if(typeof value !== 'number') {
    labelRef.value?.scrollIntoView?.({block: 'center'});
    return;
  }
  const filterId = selectedFilter.value?.id;
  if(filterId !== undefined) {
    itemElements.get(filterId)?.scrollIntoView?.({block: 'center'});
  }
});

watch(renderAsScrollable, (scrollable) => {
  props.hostElement?.classList?.toggle(styles.withScrollable, scrollable);
}, {immediate: true});

const cleanupEscapeHandler = appNavigationController.registerEscapeHandler(() => !search.value);

onMounted(() => {
  syncTitleNodes();
  if(!IS_MOBILE && renderAsScrollable.value) {
    focusTimer = setTimeout(() => {
      inputRef.value?.focus();
    }, 100);
  }
});

onBeforeUnmount(() => {
  clearTimeout(focusTimer);
  clearHighlights();
  cleanupTooltip();
  cleanupEscapeHandler();
  middlewareHelper.destroy();
  state.onCleanup?.();
});

defineExpose({
  closeTooltip: closeAndDisableTooltip,
  updateProps
});
</script>

<template lang="pug">
div(
  v-if="renderAsScrollable"
  :class="[styles.ScrollableContainer, IS_MOBILE && styles.mobile]"
  :style="{'--max-visible-items': MAX_VISIBLE_SCROLL_ITEMS}"
)
  input(
    v-if="!IS_MOBILE"
    ref="inputRef"
    :class="styles.Input"
    :value="search"
    @input="onSearchInput"
    @blur="onInputBlur"
    @keydown="onInputKeyDown"
  )
  span(v-if="!searchableResult.visibleFoldersCount" :class="styles.EmptySearchTip") {{ emptySearchText }}
  div(:class="['scrollable', 'scrollable-y', styles.Scrollable]")
    div(
      v-if="!IS_MOBILE"
      ref="labelRef"
      :class="styles.Label"
      @pointerenter="showHint"
    )
      span(:class="styles.LabelText") {{ searchLabelText }}
      span(ref="infoIconRef" :class="TGICO_CLASS") {{ getIconContent('info') }}
    div(
      v-for="item in searchableResult.folders"
      :key="item.entry.filter.id"
      :ref="makeItemRef(item.entry.filter.id)"
      :class="['btn-menu-item', 'rp-overflow', styles.Item, isSelected(item.entry.filter.id) && styles.selected, item.hidden && styles.Hidden]"
      @click="onItemClick($event, item.entry.filter)"
    )
      span(:class="['btn-menu-item-icon', styles.ItemIcon]")
        FolderAnimatedIcon(
          v-if="(item.entry.docId || item.entry.emoji) && !failedIconIds.has(item.entry.filter.id)"
          color="primary-text-color"
          :doc-id="item.entry.docId"
          :emoji="item.entry.emoji"
          :size="20"
          :dont-animate="item.entry.dontAnimate"
          @fail="onIconFail(item.entry.filter.id)"
        )
        span(v-else :class="TGICO_CLASS") {{ getIconContent(item.entry.fallbackIcon) }}
        span(v-if="isInFilter(item.entry.filter)" :class="styles.ItemIconCheck")
          span(:class="TGICO_CLASS") {{ getIconContent('check') }}
      span(:class="['btn-menu-item-text', styles.ItemLabel]")
        span(:ref="makeTitleSlotRef(item.entry.filter.id)")
        span(v-if="isSelected(item.entry.filter.id)" :class="[TGICO_CLASS, styles.ItemLabelEnter]") {{ getIconContent('enter') }}
template(v-else)
  div(
    v-for="item in searchableResult.folders"
    :key="item.entry.filter.id"
    :ref="makeItemRef(item.entry.filter.id)"
    :class="['btn-menu-item', 'rp-overflow', styles.Item, isSelected(item.entry.filter.id) && styles.selected]"
    @click="onItemClick($event, item.entry.filter)"
  )
    span(:class="['btn-menu-item-icon', styles.ItemIcon]")
      FolderAnimatedIcon(
        v-if="(item.entry.docId || item.entry.emoji) && !failedIconIds.has(item.entry.filter.id)"
        color="primary-text-color"
        :doc-id="item.entry.docId"
        :emoji="item.entry.emoji"
        :size="20"
        :dont-animate="item.entry.dontAnimate"
        @fail="onIconFail(item.entry.filter.id)"
      )
      span(v-else :class="TGICO_CLASS") {{ getIconContent(item.entry.fallbackIcon) }}
      span(v-if="isInFilter(item.entry.filter)" :class="styles.ItemIconCheck")
        span(:class="TGICO_CLASS") {{ getIconContent('check') }}
    span(:class="['btn-menu-item-text', styles.ItemLabel]")
      span(:ref="makeTitleSlotRef(item.entry.filter.id)")
      span(v-if="isSelected(item.entry.filter.id)" :class="[TGICO_CLASS, styles.ItemLabelEnter]") {{ getIconContent('enter') }}
</template>
