<script setup>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import I18n from '@lib/langPack';
import IS_WEB_AUTHN_SUPPORTED from '@environment/webAuthn';
import anchorCallback from '@helpers/dom/anchorCallback';
import {formatSystemTimestamp} from '@helpers/date';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import usePasskeys from '@/vue/composables/usePasskeys';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import PasscodeLottie from '@components/vueTabs/PasscodeLottie.vue';
import backend from '@backend';
const props = defineProps({
    controller: {type: Object, required: false},
    payload: {type: Object, required: false},
    confirmDelete: {type: Function, required: false},
    openPasskeyDetails: {type: Function, required: false}
});
const i18nAdapter = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const passkeysController = props.controller || props.payload;
const {snapshot} = usePasskeys(passkeysController);
const languageVersion = ref(0);
const captionHost = ref();
let disposed = false;
function t(key, args) {
    languageVersion.value;
    return i18nAdapter.t(key, args);
}
function renderCaption() {
    if(!captionHost.value)
        return;
    const learnMore = anchorCallback(() => {
        void openCreationPopup();
    });
    const content = I18n.format('Privacy.Passkeys.Caption', false, [learnMore]);
    captionHost.value.replaceChildren(...content);
}
function subtitle(passkey) {
    const created = t('Privacy.Passkey.Created', [formatSystemTimestamp(passkey.date)]);
    const lastUsedAt = backend.model.auth.passkeyDetails(passkey)?.lastUsedAt;
    if(!lastUsedAt)
        return created;
    return created + ' • ' + t('Privacy.Passkey.LastUsage', [formatSystemTimestamp(lastUsedAt)]);
}
async function remove(passkey) {
    try {
        const confirmDelete = props.confirmDelete || (await import('@components/confirmationPopup')).default;
        await confirmDelete({
            titleLangKey: 'Passkey.Deletion.Title',
            descriptionLangKey: 'Passkey.Deletion.Text',
            button: {langKey: 'Delete', isDanger: true}
        });
    }
    catch(_a) {
        return;
    }
    if(!disposed)
        await passkeysController.delete(passkey.id);
}
function openCreationPopup() {
    if(!disposed)
        props.openPasskeyDetails?.({controller: passkeysController});
}
async function create() {
    try {
        await passkeysController.register();
    }
    catch(_a) { }
}
onMounted(async() => {
    i18nAdapter.subscribe(() => {
        languageVersion.value++;
        renderCaption();
    }, lifecycle);
    renderCaption();
    if(!snapshot.value.loaded) {
        try {
            await passkeysController.load();
        } catch{
            // Controller handles snapshot error state; prevent unhandled rejection on mount.
        }
    }
});
onBeforeUnmount(() => {
    disposed = true;
    lifecycle.dispose();
});
</script>

<template lang="pug">
div.passkeys-settings(data-testid="passkeys-settings" :aria-busy="snapshot.loading")
  .sidebar-left-section-container
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .passkeys-header
            PasscodeLottie(name="key" :size="100")
            .passkeys-subtitle {{ t('Passkey.Subtitle') }}
          .passkeys-items
            StateBlock(
              v-if="snapshot.loading && !snapshot.loaded"
              kind="loading"
              :message="t('Loading')"
              test-id="passkey-loading"
              compact
            )
            button.row.row-with-padding.row-with-icon.row-clickable.hover-effect(
              v-for="passkey in snapshot.passkeys"
              :key="passkey.id"
              type="button"
              :disabled="snapshot.deletingIds.has(passkey.id)"
              :data-testid="'passkey-row-' + passkey.id"
              :aria-label="passkey.name"
              @click="remove(passkey)"
            )
              .row-icon.tgico(v-if="!backend.model.auth.passkeyDetails(passkey)?.emojiId") {{ '🔑' }}
              .row-title-row.row-row
                .row-title.text-bold {{ passkey.name }}
              .row-subtitle-row.row-row
                .row-subtitle {{ subtitle(passkey) }}
            button.btn-primary.primary.btn-transparent(
              v-if="IS_WEB_AUTHN_SUPPORTED && snapshot.passkeys.length < snapshot.maxPasskeys"
              type="button"
              data-testid="passkey-create"
              :disabled="snapshot.creating"
              @click="create"
            )
              span.tgico.button-icon + 
              | {{ t('Privacy.Passkey.Create') }}
          .passkey-caption(ref="captionHost" data-testid="passkey-caption")
          StateBlock(
            v-if="snapshot.error"
            kind="error"
            :message="t('Passkey.CreationError')"
            test-id="passkey-error"
            compact
          )
</template>
