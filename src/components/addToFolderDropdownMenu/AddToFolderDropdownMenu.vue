<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch} from 'vue';
import {IS_MOBILE} from '@environment/userAgent';
import {getMiddleware} from '@helpers/middleware';
import I18n from '@lib/langPack';
import appNavigationController from '@components/appNavigationController';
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
import {wrapFolderTitleInSpan} from '@components/addToFolderDropdownMenu/utils';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsStack from '@/vue/common/DsStack.vue';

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
    span.classList.add('add-to-folder__item-label-text');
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
  props.hostElement?.classList?.toggle('add-to-folder--with-scrollable', scrollable);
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
.add-to-folder__scrollable-container(
  v-if="renderAsScrollable"
  :class="{'is-mobile-layout': IS_MOBILE}"
  :style="{'--max-visible-items': MAX_VISIBLE_SCROLL_ITEMS}"
)
  input.add-to-folder__input(
    v-if="!IS_MOBILE"
    ref="inputRef"
    :value="search"
    @input="onSearchInput"
    @blur="onInputBlur"
    @keydown="onInputKeyDown"
  )
  span.add-to-folder__empty-tip(v-if="!searchableResult.visibleFoldersCount") {{ emptySearchText }}
  .scrollable.scrollable-y.add-to-folder__scrollable
    .add-to-folder__label(
      v-if="!IS_MOBILE"
      ref="labelRef"
      @pointerenter="showHint"
    )
      span.add-to-folder__label-text {{ searchLabelText }}
      span.add-to-folder__info-icon(ref="infoIconRef")
        DsIcon(name="info")
    .btn-menu-item.rp-overflow.add-to-folder__item(
      v-for="item in searchableResult.folders"
      :key="item.entry.filter.id"
      :ref="makeItemRef(item.entry.filter.id)"
      :class="{'is-selected': isSelected(item.entry.filter.id), 'is-hidden': item.hidden}"
      @click="onItemClick($event, item.entry.filter)"
    )
      span.btn-menu-item-icon.add-to-folder__item-icon
        FolderAnimatedIcon(
          v-if="(item.entry.docId || item.entry.emoji) && !failedIconIds.has(item.entry.filter.id)"
          color="primary-text-color"
          :doc-id="item.entry.docId"
          :emoji="item.entry.emoji"
          :size="20"
          :dont-animate="item.entry.dontAnimate"
          @fail="onIconFail(item.entry.filter.id)"
        )
        DsIcon(v-else :name="item.entry.fallbackIcon")
        span.add-to-folder__item-check(v-if="isInFilter(item.entry.filter)")
          DsIcon(name="check")
      DsStack.btn-menu-item-text.add-to-folder__item-label(direction="row" align="center" justify="between" gap="xs" full-width)
        span(:ref="makeTitleSlotRef(item.entry.filter.id)")
        DsIcon.add-to-folder__item-enter(v-if="isSelected(item.entry.filter.id)" name="enter")
template(v-else)
  .btn-menu-item.rp-overflow.add-to-folder__item(
    v-for="item in searchableResult.folders"
    :key="item.entry.filter.id"
    :ref="makeItemRef(item.entry.filter.id)"
    :class="{'is-selected': isSelected(item.entry.filter.id)}"
    @click="onItemClick($event, item.entry.filter)"
  )
    span.btn-menu-item-icon.add-to-folder__item-icon
      FolderAnimatedIcon(
        v-if="(item.entry.docId || item.entry.emoji) && !failedIconIds.has(item.entry.filter.id)"
        color="primary-text-color"
        :doc-id="item.entry.docId"
        :emoji="item.entry.emoji"
        :size="20"
        :dont-animate="item.entry.dontAnimate"
        @fail="onIconFail(item.entry.filter.id)"
      )
      DsIcon(v-else :name="item.entry.fallbackIcon")
      span.add-to-folder__item-check(v-if="isInFilter(item.entry.filter)")
        DsIcon(name="check")
    DsStack.btn-menu-item-text.add-to-folder__item-label(direction="row" align="center" justify="between" gap="xs" full-width)
      span(:ref="makeTitleSlotRef(item.entry.filter.id)")
      DsIcon.add-to-folder__item-enter(v-if="isSelected(item.entry.filter.id)" name="enter")
</template>

<style scoped lang="scss">
:global(.add-to-folder--with-scrollable) {
  padding-top: 0 !important;
  padding-bottom: 0 !important;
}

.add-to-folder__scrollable-container {
  padding: inherit;
  position: relative;
  --aditional-height: var(--ds-space-4-5);
  height: calc(var(--ds-space-8) * var(--max-visible-items, 8) + var(--aditional-height, var(--ds-space-4-5)));

  &.is-mobile-layout {
    --aditional-height: 0;
  }
}

.add-to-folder__scrollable {
  padding-bottom: var(--ds-space-1);
}

:global(.is-mobile) .add-to-folder__scrollable {
  padding-top: var(--ds-space-2);
  padding-bottom: var(--ds-space-2);
}

.add-to-folder__input {
  width: 0;
  height: 0;
  opacity: 0;
  margin: 0;
  padding: 0;
  border: none;
  pointer-events: none;
  position: absolute;
}

.add-to-folder__empty-tip {
  position: absolute;
  width: 100%;
  top: var(--ds-pct-50);
  left: 0;
  transform: translateY(var(--ds-pct-neg-50));
  padding: 0 var(--ds-space-6);
  font-size: var(--ds-text-xs);
  text-align: center;
  word-wrap: break-word;
}

.add-to-folder__label {
  position: relative;
  font-size: var(--ds-text-xs);
  font-weight: var(--ds-weight-medium);
  padding: var(--ds-space-1) var(--ds-space-4);
  color: var(--secondary-text-color);
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
}

.add-to-folder__label-text {
  max-width: 100%;
  padding-right: var(--ds-space-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.add-to-folder__info-icon {
  display: inline-flex;
  align-items: center;
}

.add-to-folder__item {
  &.is-selected {
    background-color: var(--light-secondary-text-color);
  }

  &.is-hidden {
    display: none;
  }
}

.add-to-folder__item-icon {
  position: relative;
}

.add-to-folder__item-check {
  position: absolute;
  right: calc(var(--ds-space-1-25) * -1);
  bottom: calc(var(--ds-space-0-5) * -1);
  font-size: var(--ds-text-xs);
  line-height: 1;
  display: flex;
  color: var(--surface-color);
  background-color: var(--primary-text-color);
  border-radius: var(--ds-radius-round);
  border: var(--ds-border-width-hairline) solid var(--surface-color);
}

.add-to-folder__item-label {
  gap: var(--ds-space-1-5);
}

:deep(.add-to-folder__item-label-text) {
  --custom-emoji-size: var(--ds-em-1-25);
}

.add-to-folder__item-enter {
  opacity: 0.5;
}
</style>
