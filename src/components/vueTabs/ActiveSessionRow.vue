<script setup vapor>
import {onBeforeUnmount, ref} from 'vue';
import {formatDateAccordingToTodayNew} from '@helpers/date';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import SessionPeerTitle from '@components/vueTabs/SessionPeerTitle.vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
const props = defineProps({
    row: {type: Object, required: true},
    middleware: {type: [Function, Object], required: true},
    avatarSize: {type: Number, required: false}
});
const emit = defineEmits(['activate', 'contextmenu']);
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function handleKeydown(event) {
    if(!props.row.interactive || props.row.disabled || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    emit('activate', props.row);
}
function handleClick() {
    if(!props.row.interactive || props.row.disabled) return;
    emit('activate', props.row);
}
function handleContextMenu(event) {
    if(!props.row.interactive || props.row.disabled) return;
    emit('contextmenu', event, props.row);
}
function rowTestId() {
    if(props.row.kind === 'web')
        return 'active-web-session-row';
    return props.row.current ? 'active-session-current' : 'active-session-row';
}
function dateText(timestamp) {
    return timestamp ? formatDateAccordingToTodayNew(new Date(timestamp * 1000)).textContent || '' : '';
}
onBeforeUnmount(() => {
    lifecycle.dispose();
});
</script>

<template lang="pug">
div.row.row-clickable.hover-effect.session-row.row-with-padding(
  :class="{'is-disabled': row.disabled}"
  :data-testid="rowTestId()"
  :data-session-id="row.id"
  :data-hash="row.kind === 'web' ? row.id : row.hash"
  :data-business-bot="row.kind === 'connectedBot' ? String(row.connectedBot?.bot_id) : undefined"
  :data-peer-id="row.peerId"
  :role="row.interactive ? 'button' : undefined"
  :tabindex="row.interactive && !row.disabled ? 0 : undefined"
  :aria-disabled="row.disabled || undefined"
  @click="handleClick"
  @keydown="handleKeydown"
  @contextmenu="handleContextMenu"
)
  .row-media(v-if="row.peerId" :class="`row-media-${avatarSize || (row.kind === 'web' ? 'big' : '40')}`")
    SessionAvatar(:peer-id="row.peerId" :size="avatarSize || (row.kind === 'web' ? 48 : 40)" :middleware="middleware")
  .row-title-row.row-row
    .row-title
      SessionPeerTitle(v-if="row.peerId" :peer-id="row.peerId" :username="row.kind === 'connectedBot'")
      template(v-else) {{ row.title }}
    .row-title.row-title-right(v-if="row.dateTimestamp") {{ dateText(row.dateTimestamp) }}
  .row-midtitle(v-if="row.details") {{ row.details }}
  .row-subtitle(v-if="row.subtitle || row.subtitleLangKey")
    template(v-if="row.subtitleLangKey") {{ t(row.subtitleLangKey) }}
    template(v-else) {{ row.subtitle }}
</template>
