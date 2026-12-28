<script setup>
import {nextTick, onBeforeUnmount, onMounted, ref, shallowRef, toRaw, watch} from 'vue';
import {getIconContent} from '@components/icon';
import InputSearch from '@components/inputSearch';
import fastSmoothScroll, {fastSmoothScrollToStart} from '@helpers/fastSmoothScroll';
import placeCaretAtEnd from '@helpers/dom/placeCaretAtEnd';
import rootScope from '@lib/rootScope';
import EmoticonsSearchGroup from '@components/emoticonsDropdown/EmoticonsSearchGroup.vue';

const props = defineProps({
  animatedItemGroup: {type: String, default: undefined},
  categoryColor: {type: String, default: undefined},
  controller: {type: Object, required: true},
  debounceTime: {type: Number, default: 0},
  hasGroups: {type: Boolean, default: false},
  hasLoader: {type: Boolean, default: true},
  placeholder: {type: String, default: 'Search'},
  resultsTarget: {type: Object, required: true},
  type: {type: String, required: true},
  verifyDebounce: {type: Function, default: undefined}
});
const snapshot = shallowRef(props.controller.getSnapshot());
const inputHost = ref();
const groupsScroll = ref();
const groupArrow = ref();
const emojiGroups = shallowRef([]);
let inputSearch;
let unsubscribe;
let mounted = true;

const vRenderedElement = (element, {value}) => {
  const raw = toRaw(value);
  if(raw && element.firstChild !== raw)
    element.replaceChildren(raw);
};

function selectGroup(group, event) {
  props.controller.setGroup(group);
  fastSmoothScroll({
    axis: 'x',
    container: groupsScroll.value,
    element: event.currentTarget,
    position: 'center'
  });
}

function clearGroup() {
  props.controller.setGroup(undefined);
  fastSmoothScrollToStart(groupsScroll.value, 'x');
  nextTick(() => inputSearch && placeCaretAtEnd(inputSearch.input, true, true));
}

function onGroupsScroll() {
  groupsScroll.value.classList.toggle('is-scrolled', groupsScroll.value.scrollLeft > 0);
}

function onGroupsClick(event) {
  if(event.target === inputSearch.currentPlaceholder) {
    placeCaretAtEnd(inputSearch.input, true, true);
  }
}

watch(snapshot, (value) => {
  if(props.hasLoader && inputSearch) inputSearch.toggleLoading(value.debounced || value.loading);
  inputSearch?.searchIcon.classList.toggle('is-hiding', !!value.group);
});

onMounted(async() => {
  unsubscribe = props.controller.subscribe((value) => snapshot.value = value);
  inputSearch = new InputSearch({
    debounceTime: props.debounceTime,
    noBorder: true,
    noFocusEffect: true,
    onChange: (value) => props.controller.setQuery(value),
    onDebounce: (value) => props.controller.setDebounced(value),
    onFocusChange: (value) => props.controller.setFocused(value),
    placeholder: props.placeholder,
    verifyDebounce: props.verifyDebounce
  });
  inputSearch.container.classList.add('emoticons-search-input-container');
  inputSearch.input.classList.add('emoticons-search-input');
  inputHost.value.append(inputSearch.container);

  if(props.hasGroups) {
    inputSearch.input.after(groupsScroll.value);
    groupsScroll.value.prepend(inputSearch.currentPlaceholder);
    inputSearch.currentPlaceholder.classList.remove('will-animate');
    inputSearch.searchIcon.classList.add('will-animate');
    inputSearch.searchIcon.after(groupArrow.value);
    const groups = await rootScope.managers.appEmojiManager.getEmojiGroups(
      props.type === 'stickers' ? 'stickers' : 'esg'
    );
    if(mounted) emojiGroups.value = groups.filter((group) =>
      props.type === 'stickers' || group._ !== 'emojiGroupPremium'
    );
  }
});

onBeforeUnmount(() => {
  mounted = false;
  unsubscribe?.();
  inputSearch?.remove();
});
</script>

<template lang="pug">
.emoticons-search-vue
  .emoticons-search-input-host(ref="inputHost")
  .emoticons-search-input-scrollable(
    v-if="hasGroups"
    ref="groupsScroll"
    :class="{'is-searching': snapshot.searching}"
    role="toolbar"
    aria-label="Emoji groups"
    @click="onGroupsClick"
    @scroll.passive="onGroupsScroll"
  )
    button.btn-icon.emoticons-search-input-arrow(
      ref="groupArrow"
      type="button"
      :class="{'is-hiding': !snapshot.group}"
      aria-label="Back to search"
      @click="clearGroup"
    )
      span.tgico.button-icon(aria-hidden="true") {{ getIconContent('arrow_prev') }}
    .emoticons-search-input-categories
      EmoticonsSearchGroup(
        v-for="(entry, index) in emojiGroups"
        :key="entry.group.id || entry.group.title || index"
        :active="snapshot.group === entry.group"
        :color="categoryColor"
        :document="entry.document"
        :group="entry.group"
        :item-group="animatedItemGroup"
        @select="selectGroup"
      )
  Teleport(:to="resultsTarget")
    Transition(name="emoticons-search-result")
      .animated-item(
        :key="snapshot.renderedRevision"
        v-rendered-element="snapshot.rendered.element"
      )
</template>

<style scoped>
.emoticons-search-result-enter-active,
.emoticons-search-result-leave-active {
  transition: opacity 200ms var(--transition-standard-easing);
}

.emoticons-search-result-enter-from,
.emoticons-search-result-leave-to {
  opacity: 0;
}

.emoticons-search-input-scrollable {
  display: flex;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
}
</style>
