<script setup vapor>
import {computed, nextTick, onBeforeUnmount, shallowRef, watch} from 'vue';
import highlightText from '@helpers/dom/textHighlight';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import SessionPeerTitle from '@components/vueTabs/SessionPeerTitle.vue';
import {formatPrivateSearchTimestamp, getPrivateSearchResultId} from '@components/vueTabs/privateSearchModel';

const props = defineProps({
  avatarControllerFactory: {type: Function, required: false},
  locale: {type: String, required: false},
  middleware: {type: [Function, Object], required: true},
  peersAdapter: {type: Object, required: false},
  query: {type: String, required: true},
  row: {type: Object, required: true},
  selected: {type: Boolean, required: true}
});
const emit = defineEmits(['open']);
const preview = shallowRef();
let highlight;

const time = computed(() => formatPrivateSearchTimestamp(props.row.date, new Date(), props.locale));
const datetime = computed(() => new Date(props.row.date * 1000).toISOString());
const testId = computed(() => `private-search-result-${props.row.mid}`);

async function applyHighlight() {
  highlight?.dispose();
  highlight = undefined;
  await nextTick();
  if(preview.value && props.query.trim()) {
    highlight = highlightText({
      container: preview.value,
      match: {type: 'search', query: props.query}
    });
  }
}

watch(() => [props.query, props.row.preview], () => void applyHighlight(), {immediate: true});
onBeforeUnmount(() => highlight?.dispose());
</script>

<template lang="pug">
button.private-search-result.row.row-clickable.hover-effect(
  type="button"
  role="option"
  :id="getPrivateSearchResultId(row)"
  :aria-selected="selected"
  :class="{active: selected}"
  :data-mid="row.mid"
  :data-testid="testId"
  @click="emit('open', row)"
)
  .row-media.row-media-bigger
    SessionAvatar(
      :controller-factory="avatarControllerFactory"
      :peer-id="row.senderPeerId"
      :size="48"
      :middleware="middleware"
    )
  .row-row.private-search-result-content
    .row-title-row
      .row-title.private-search-result-title
        span(v-if="row.fromName") {{ row.fromName }}
        SessionPeerTitle(v-if="!row.fromName" :peer-id="row.senderPeerId" :peers-adapter="peersAdapter")
      time.row-title-right(:datetime="datetime") {{ time }}
    .row-subtitle(ref="preview") {{ row.preview }}
</template>

<style scoped>
.private-search-result {
  width: 100%;
  min-height: var(--ds-size-72);
  border: 0;
  border-radius: var(--border-radius-medium, var(--ds-radius-lg));
  color: inherit;
  text-align: start;
}

.private-search-result.active {
  background: var(--surface-color-hover, rgba(127, 127, 127, .14));
}

.private-search-result-content {
  min-width: 0;
}

.private-search-result-title,
.row-subtitle {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
