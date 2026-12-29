<script setup vapor>
import {ref} from 'vue';
import {FOLDER_ID_ALL} from '@appManagers/constants';
import FolderTitle from '@components/sidebarLeft/foldersSidebarContent/FolderTitle.vue';
import {createFoldersAdapter} from '@/vue/adapters/folders';
import useFolders from '@/vue/composables/useFolders';

const props = defineProps({
  adapter: {type: Object, required: false},
  controller: {type: Object, required: true},
  target: {type: Object, required: true}
});
const {folderItems} = useFolders(props.adapter || createFoldersAdapter());
const selectedId = ref(FOLDER_ID_ALL);

function title(item) {
  return item.id === FOLDER_ID_ALL ? 'All Chats' :
    typeof item.title === 'string' ? item.title : item.title?.text || '';
}

async function select(item, index, element) {
  if(!await props.controller.select(item.id, index)) return;
  selectedId.value = item.id;
  element?.scrollIntoView({behavior: 'smooth', block: 'nearest', inline: 'nearest'});
}
</script>

<template lang="pug">
Teleport(:to="target")
  .menu-horizontal-gradient-container.popup-forward-folder-tabs-gradient-container(aria-hidden="true")
    .menu-horizontal-gradient.menu-horizontal-gradient-color-background.popup-forward-folder-tabs-gradient
  .menu-horizontal-scrollable.popup-forward-folder-tabs
    .scrollable.scrollable-x
      .menu-horizontal-div(role="tablist" aria-label="Chat folders")
        button.menu-horizontal-div-item(
          v-for="(item, index) in folderItems"
          :key="item.id"
          type="button"
          role="tab"
          :class="{active: selectedId === item.id}"
          :data-filter-id="item.id"
          :aria-label="title(item)"
          :aria-selected="selectedId === item.id ? 'true' : 'false'"
          @click="select(item, index, $event.currentTarget)"
        )
          i.menu-horizontal-div-item-background(aria-hidden="true")
          .menu-horizontal-div-item-span
            span.text-super
              template(v-if="item.id === FOLDER_ID_ALL") All Chats
              FolderTitle(
                v-if="item.id !== FOLDER_ID_ALL"
                :title="item.filter.title"
                color="secondary-text-color"
                :dont-animate="item.dontAnimate"
              )
            .badge.badge-20(
              v-if="item.notifications.count"
              :class="item.notifications.muted ? 'badge-gray' : 'badge-primary'"
            ) {{ item.notifications.count }}
</template>

<style lang="scss">
.popup-forward-folder-tabs {
  .scrollable-x {
    display: flex;
    flex-wrap: wrap;
    overflow: hidden;
  }

  .menu-horizontal-div-item {
    border: 0;
    color: inherit;
    background: transparent;
  }
}
</style>
