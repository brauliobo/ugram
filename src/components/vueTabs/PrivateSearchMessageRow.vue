<script setup>
import {computed, nextTick, onBeforeUnmount, shallowRef, watch} from 'vue';
import highlightText from '@helpers/dom/textHighlight';
import Row from '@/vue/common/layout/Row.vue';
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

watch([() => props.query, () => props.row.preview], () => void applyHighlight(), {immediate: true});
onBeforeUnmount(() => highlight?.dispose());
</script>

<template lang="pug">
Row.private-search-result(
  clickable
  single-line
  role="option"
  :id="getPrivateSearchResultId(row)"
  :selected="selected"
  :aria-selected="selected"
  :class="{active: selected}"
  :data-mid="row.mid"
  :test-id="testId"
  @click="emit('open', row)"
)
  template(#leading="")
    SessionAvatar(
      :controller-factory="avatarControllerFactory"
      :peer-id="row.senderPeerId"
      :size="48"
      :middleware="middleware"
    )
  .private-search-result-header
    .private-search-result-title
      span(v-if="row.fromName") {{ row.fromName }}
      SessionPeerTitle(v-if="!row.fromName" :peer-id="row.senderPeerId" :peers-adapter="peersAdapter")
    time.private-search-result-time(:datetime="datetime") {{ time }}
  .private-search-result-preview(ref="preview") {{ row.preview }}
</template>

<style scoped>
.private-search-result {
  min-height: var(--ds-size-72);
  border-radius: var(--border-radius-medium, var(--ds-radius-lg));
}

.private-search-result:hover,
.private-search-result.active {
  background: var(--ds-hover-chat);
}

.private-search-result-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-2);
  width: 100%;
  min-width: 0;
}

.private-search-result-title {
  flex: 1 1 auto;
  min-width: 0;
  font-size: var(--ds-text-xl);
  font-weight: var(--ds-weight-medium);
  line-height: var(--ds-leading-snug);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.private-search-result-time {
  flex: 0 0 auto;
  color: var(--secondary-text-color);
  font-size: var(--ds-text-sm);
  white-space: nowrap;
}

.private-search-result-preview {
  width: 100%;
  color: var(--secondary-text-color);
  font-size: var(--type-secondary-size);
  line-height: var(--type-secondary-leading);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
