<script setup vapor>
import {ref} from 'vue';
import {getIconContent} from '@components/icon';

const props = defineProps({
  items: {type: Array, required: true},
  initialSelectedId: {type: String, default: 'chats'},
  moreLabel: {type: String, default: 'More'},
  desktop: {type: Boolean, default: true}
});

const root = ref();
const moreButton = ref();
const selectedId = ref(props.initialSelectedId);
const isDesktop = ref(props.desktop);

function onItemClick(item, event) {
  item.onClick?.(event);
}

function setSelectedId(id) {
  selectedId.value = id;
}

function setDesktop(desktop) {
  isDesktop.value = !!desktop;
}

function getElements() {
  const buttons = new Map();
  if(root.value) {
    root.value.querySelectorAll('button[data-navigation-id]').forEach((button) => {
      buttons.set(button.dataset.navigationId, button);
    });
  }

  return {
    bottomBar: root.value,
    buttons,
    moreButton: moreButton.value
  };
}

defineExpose({
  getElements,
  setDesktop,
  setSelectedId
});
</script>

<template lang="pug">
nav.ugram-sidebar-bottom-bar(
  ref="root"
  aria-label="Main navigation"
  :inert="isDesktop ? undefined : ''"
  :aria-hidden="String(!isDesktop)"
)
  button.btn-icon.ugram-sidebar-bottom-bar__button(
    v-for="item in props.items"
    :key="item.id"
    type="button"
    :class="{'is-selected': selectedId === item.id}"
    :data-navigation-id="item.id"
    :aria-label="item.label"
    :title="item.label"
    :aria-current="selectedId === item.id ? 'page' : undefined"
    @click="onItemClick(item, $event)"
  )
    span.tgico.button-icon(aria-hidden="true") {{ getIconContent(item.icon) }}
  button.btn-icon.ugram-sidebar-bottom-bar__button.sidebar-tools-button(
    ref="moreButton"
    type="button"
    data-testid="desktop-sidebar-more"
    :aria-label="props.moreLabel"
    :title="props.moreLabel"
  )
    span.tgico.button-icon(aria-hidden="true") {{ getIconContent('more') }}
</template>
