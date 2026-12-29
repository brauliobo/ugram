<script setup vapor>
import {onBeforeUnmount, onMounted, ref} from 'vue';

const props = defineProps({
  controller: {type: Object, required: true},
  selection: {type: Object, default: undefined},
  onReady: {type: Function, default: undefined},
  onSelectionChange: {type: Function, default: undefined}
});
const snapshot = ref(props.controller.getSnapshot());
const grid = ref();
let unsubscribe;

function activate(story, event) {
  if(props.selection?.isSelecting) {
    props.selection.toggleMid(props.controller.peerId, story.id);
    event.currentTarget.classList.toggle('is-selected', props.selection.isMidSelected(props.controller.peerId, story.id));
    props.onSelectionChange?.();
    return;
  }
  props.controller.openStory(story.id, event.currentTarget);
}

onMounted(() => {
  unsubscribe = props.controller.subscribe(next => snapshot.value = {...next, items: next.items.slice()});
  props.onReady?.();
  void props.controller.start();
});

onBeforeUnmount(() => {
  unsubscribe?.();
  props.controller.dispose();
});
</script>

<template lang="pug">
.search-super-content-container.search-super-content-stories(data-testid="stories-profile-grid")
  .stories-grid(v-if="snapshot.status === 'success'" ref="grid" role="grid")
    button.search-super-item.stories-grid-item(
      v-for="story in snapshot.items"
      :key="story.id"
      type="button"
      role="gridcell"
      :data-mid="story.id"
      :data-peer-id="controller.peerId"
      @click="activate(story, $event)"
    )
      img(v-if="story.previewUrl" :src="story.previewUrl" alt="")
      span(v-else) {{ story.id }}
      span.stories-grid-check(v-if="selection?.isMidSelected(controller.peerId, story.id)") ✓
  .stories-grid-state(v-else-if="snapshot.status === 'loading'" role="status") Loading…
  .stories-grid-state(v-else-if="snapshot.status === 'error'" role="alert") Unable to load stories.
  .stories-grid-state(v-else) No stories
</template>

<style scoped>
.stories-grid { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap: var(--ds-space-2); padding: var(--ds-space-2); }
.stories-grid-item { position:relative; aspect-ratio:1; overflow:hidden; border:0; border-radius: var(--ds-radius-md-lg); color:var(--primary-text-color); background:var(--secondary-bg-color, var(--ds-viewer-surface-hover)); cursor:pointer; }
.stories-grid-item img { width:100%; height:100%; object-fit:cover; }
.stories-grid-item span:not(.stories-grid-check) { display:grid; height:100%; place-items:center; font-size: var(--ds-text-xl-lg); }
.stories-grid-check { position:absolute; right:var(--ds-space-1-5); bottom:var(--ds-space-1-5); display:grid; width:var(--ds-space-5-5); height:var(--ds-space-5-5); place-items:center; border-radius: var(--ds-radius-round); color:var(--ds-color-white); background:var(--accent-color, var(--ds-premium-accent)); }
.stories-grid-state { padding: var(--ds-space-6); color:var(--secondary-text-color); text-align:center; }
</style>
