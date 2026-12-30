<script setup>
import {computed} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import Row from '@/vue/common/layout/Row.vue';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';

const props = defineProps({
  exception: {type: Object, required: true},
  middleware: {type: [Function, Object], required: true}
});
const emit = defineEmits(['activate']);
const i18n = createI18nAdapter();
const subtitle = computed(() => props.exception.restrictionKeys.length ?
  props.exception.restrictionKeys.map((key) => i18n.t(key)).join(', ') :
  i18n.t('UserRestrictionsBy', [props.exception.restrictedByTitle]));
</script>

<template lang="pug">
Row.group-permissions-exception-row(
  clickable
  single-line
  :title="exception.title"
  :subtitle="subtitle"
  :data-peer-id="exception.peerId"
  test-id="group-permissions-exception-row"
  @click="emit('activate', exception.peerId)"
)
  template(#leading="")
    SessionAvatar(:peer-id="exception.peerId" :size="42" :middleware="middleware")
</template>

<style scoped>
.group-permissions-exception-row {
  min-height: var(--ds-space-15);
}
</style>
