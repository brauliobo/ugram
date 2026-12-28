<script setup vapor>
import {onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {getIconContent} from '@components/icon';
import cancelEvent from '@helpers/dom/cancelEvent';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';

const props = defineProps({
  controller: {type: Object, required: true}
});
const snapshot = shallowRef(props.controller.getSnapshot());
const element = shallowRef();
const container = shallowRef();
const tabs = shallowRef();
const searchButton = shallowRef();
const deleteButton = shallowRef();
const adapterLifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const isRtl = ref(i18nAdapter.getSnapshot().isRTL);
let unsubscribe;
const detachInteractions = [];

function attachInteractions() {
  detachInteractions.push(attachClickEvent(tabs.value, (event) => {
    const button = event.target.closest('[data-tab]');
    if(!button || !tabs.value.contains(button)) return;
    props.controller.requestTab(Number(button.dataset.tab));
  }));
  detachInteractions.push(attachClickEvent(searchButton.value, () => props.controller.search()));
  detachInteractions.push(attachClickEvent(deleteButton.value, (event) => {
    cancelEvent(event);
    props.controller.deleteBackward(event);
  }));
}

onMounted(() => {
  unsubscribe = props.controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
  i18nAdapter.subscribe((nextSnapshot) => isRtl.value = nextSnapshot.isRTL, adapterLifecycle);
  props.controller.attach({
    container: container.value,
    deleteButton: deleteButton.value,
    element: element.value,
    searchButton: searchButton.value,
    tabs: tabs.value
  });
  attachInteractions();
});

onBeforeUnmount(() => {
  unsubscribe?.();
  adapterLifecycle.dispose();
  for(const detach of detachInteractions) detach();
});
</script>

<template lang="pug">
.emoji-dropdown(ref="element" style="display: none" data-testid="emoticons-dropdown")
  .emoji-container
    .tabs-container(ref="container" data-testid="emoticons-tab-content")
  .emoji-tabs.menu-horizontal-div.emoticons-menu.no-stripe(
    ref="tabs"
    :class="{hide: !snapshot.tabsVisible}"
    data-testid="emoticons-tabs"
  )
    button.btn-icon.menu-horizontal-div-item.emoji-tabs-search.justify-self-start(
      ref="searchButton"
      type="button"
      data-tab="-1"
      data-testid="emoticons-search"
      aria-label="Search"
      :class="{hide: !snapshot.searchVisible}"
    )
      span.tgico.button-icon(aria-hidden="true") {{ getIconContent('search') }}
    button.btn-icon.menu-horizontal-div-item.emoji-tabs-emoji(
      type="button"
      data-tab="0"
      data-testid="emoticons-tab-emoji"
      aria-label="Emoji"
      :class="{active: snapshot.activeTabId === 0, hide: snapshot.hideEmojiTab}"
    )
      span.tgico.button-icon(aria-hidden="true") {{ getIconContent('smile') }}
    button.btn-icon.menu-horizontal-div-item.emoji-tabs-stickers(
      type="button"
      data-tab="1"
      data-testid="emoticons-tab-stickers"
      aria-label="Stickers"
      :class="{active: snapshot.activeTabId === 1}"
    )
      span.tgico.button-icon(aria-hidden="true") {{ getIconContent('stickers_face') }}
    button.btn-icon.menu-horizontal-div-item.emoji-tabs-gifs(
      type="button"
      data-tab="2"
      data-testid="emoticons-tab-gifs"
      aria-label="GIFs"
      :class="{active: snapshot.activeTabId === 2}"
    )
      span.tgico.button-icon(aria-hidden="true") {{ getIconContent('gifs') }}
    button.btn-icon.menu-horizontal-div-item.emoji-tabs-delete.justify-self-end(
      ref="deleteButton"
      type="button"
      data-tab="-1"
      data-testid="emoticons-delete"
      aria-label="Delete"
      :class="{hide: !snapshot.deleteVisible}"
    )
      span.tgico.button-icon(
        aria-hidden="true"
        :class="{'icon-reflect': isRtl}"
      ) {{ getIconContent('deleteleft') }}
</template>
