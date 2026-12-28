<script setup vapor>
import {computed} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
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
button.group-permissions-exception-row.row.row-clickable.hover-effect.row-with-padding(
  type="button"
  :data-peer-id="exception.peerId"
  data-testid="group-permissions-exception-row"
  @click="emit('activate', exception.peerId)"
)
  .row-media.row-media-abitbigger
    SessionAvatar(:peer-id="exception.peerId" :size="42" :middleware="middleware")
  .row-row
    .row-title {{ exception.title }}
    .row-subtitle {{ subtitle }}
</template>

<style scoped>
.group-permissions-exception-row {
  width: 100%;
  border: 0;
  text-align: start;
}
</style>
