<script setup vapor>
import {onBeforeUnmount, onMounted, ref, toRaw} from 'vue';
import {getMiddleware} from '@helpers/middleware';
import wrapSticker from '@components/wrappers/sticker';

const props = defineProps({
  active: {type: Boolean, default: false},
  color: {type: String, default: undefined},
  document: {type: Object, required: true},
  group: {type: Object, required: true},
  itemGroup: {type: String, default: undefined}
});
const emit = defineEmits(['select']);
const sticker = ref();
const middlewareHelper = getMiddleware();

onMounted(() => {
  wrapSticker({
    doc: toRaw(props.document),
    div: sticker.value,
    group: props.itemGroup,
    height: 24,
    middleware: middlewareHelper.get(),
    play: false,
    textColor: props.color,
    width: 24
  });
});

onBeforeUnmount(() => middlewareHelper.destroy());
</script>

<template lang="pug">
button.emoticons-search-input-category(
  type="button"
  :class="{active}"
  :title="group.title"
  :aria-label="group.title"
  @click="emit('select', group, $event)"
)
  .emoticons-search-input-category-sticker(ref="sticker" aria-hidden="true")
</template>
