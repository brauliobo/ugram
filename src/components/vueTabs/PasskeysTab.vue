<script setup>var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var _a;
import {onBeforeUnmount, onMounted, ref} from 'vue';
import I18n from '@lib/langPack';
import IS_WEB_AUTHN_SUPPORTED from '@environment/webAuthn';
import anchorCallback from '@helpers/dom/anchorCallback';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import usePasskeys from '@/vue/composables/usePasskeys';
import PasscodeLottie from '@components/vueTabs/PasscodeLottie.vue';
import styles from '@components/sidebarLeft/tabs/passkeys.module.scss';
const props = defineProps({
    controller: {type: Object, required: false},
    payload: {type: Object, required: false},
    confirmDelete: {type: Function, required: false}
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
    const created = t('Privacy.Passkey.Created', [new Date(passkey.date * 1000).toLocaleString()]);
    if(!passkey.last_usage_date)
        return created;
    return created + ' • ' + t('Privacy.Passkey.LastUsage', [new Date(passkey.last_usage_date * 1000).toLocaleString()]);
}
function remove(passkey) {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            const confirmDelete = props.confirmDelete || (yield import('@components/confirmationPopup')).default;
            yield confirmDelete({
                titleLangKey: 'Passkey.Deletion.Title',
                descriptionLangKey: 'Passkey.Deletion.Text',
                button: {langKey: 'Delete', isDanger: true}
            });
        }
        catch(_a) {
            return;
        }
        if(!disposed)
            yield passkeysController.delete(passkey.id);
    });
}
function openCreationPopup() {
    return __awaiter(this, void 0, void 0, function* () {
        const {default: showPasskeyPopup} = yield import('@components/popups/passkey');
        if(!disposed)
            showPasskeyPopup((passkey) => passkeysController.update(passkey));
    });
}
function create() {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            yield passkeysController.register();
        }
        catch(_a) { }
    });
}
onMounted(() => __awaiter(void 0, void 0, void 0, function* () {
    i18nAdapter.subscribe(() => {
        languageVersion.value++;
        renderCaption();
    }, lifecycle);
    renderCaption();
    if(!snapshot.value.loaded)
        yield passkeysController.load();
}));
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
            button.row.row-with-icon.row-clickable.hover-effect(
              v-for="passkey in snapshot.passkeys"
              :key="passkey.id"
              type="button"
              :disabled="snapshot.deletingIds.has(passkey.id)"
              :data-testid="'passkey-row-' + passkey.id"
              :aria-label="passkey.name"
              @click="remove(passkey)"
            )
              .row-icon.tgico(v-if="!passkey.software_emoji_id") {{ '🔑' }}
              .row-title-row.row-row
                .row-title.text-bold {{ passkey.name }}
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
          .passkey-error(v-if="snapshot.error" role="alert" data-testid="passkey-error") {{ t('Passkey.CreationError') }}
</template>
