<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var _a;
import { onBeforeUnmount, onMounted, ref } from 'vue';
import I18n from '@lib/langPack';
import IS_WEB_AUTHN_SUPPORTED from '@environment/webAuthn';
import anchorCallback from '@helpers/dom/anchorCallback';
import { createAdapterLifecycle, createI18nAdapter, createManagerAccess } from '@/vue/adapters';
import PasscodeLottie from '@components/vueTabs/PasscodeLottie.vue';
import styles from '@components/sidebarLeft/tabs/passkeys.module.scss';
const props = defineProps({
    payload: { type: Object, required: true },
    managers: { type: Object, required: false },
    maxPasskeys: { type: [Number, Promise], required: false },
    createPasskey: { type: Function, required: false },
    showPasskeyPopup: { type: Function, required: false }
});
const i18nAdapter = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const accountManager = ((_a = props.managers) === null || _a === void 0 ? void 0 : _a.accountManager) || createManagerAccess().get('appAccountManager');
const languageVersion = ref(0);
const max = ref(Number.POSITIVE_INFINITY);
const disabled = ref(new Set());
const captionHost = ref();
let disposed = false;
function t(key, args) {
    languageVersion.value;
    return i18nAdapter.t(key, args);
}
function renderCaption() {
    if (!captionHost.value)
        return;
    const learnMore = anchorCallback(() => {
        void openCreationPopup();
    });
    const content = I18n.format('Privacy.Passkeys.Caption', false, [learnMore]);
    captionHost.value.replaceChildren(...content);
}
function setPasskeys(next) {
    props.payload.setPasskeys(next);
}
function subtitle(passkey) {
    const created = t('Privacy.Passkey.Created', [new Date(passkey.date * 1000).toLocaleString()]);
    if (!passkey.last_usage_date)
        return created;
    return created + ' • ' + t('Privacy.Passkey.LastUsage', [new Date(passkey.last_usage_date * 1000).toLocaleString()]);
}
function remove(passkey) {
    return __awaiter(this, void 0, void 0, function* () {
        const { default: confirmationPopup } = yield import('@components/confirmationPopup');
        if (disposed)
            return;
        try {
            yield confirmationPopup({
                titleLangKey: 'Passkey.Deletion.Title',
                descriptionLangKey: 'Passkey.Deletion.Text',
                button: { langKey: 'Delete', isDanger: true }
            });
        }
        catch (_a) {
            return;
        }
        disabled.value = new Set(disabled.value).add(passkey.id);
        yield accountManager.deletePasskey(passkey.id);
        setPasskeys((passkeys) => passkeys.filter((item) => item.id !== passkey.id));
    });
}
function add(passkey) {
    setPasskeys((passkeys) => [passkey, ...passkeys]);
}
function openCreationPopup() {
    return __awaiter(this, void 0, void 0, function* () {
        if (props.showPasskeyPopup) {
            props.showPasskeyPopup(add);
            return;
        }
        const { default: showPasskeyPopup } = yield import('@components/popups/passkey');
        if (!disposed)
            showPasskeyPopup(add);
    });
}
function create() {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            if (props.createPasskey) {
                add(yield props.createPasskey());
                return;
            }
            const { createPasskey } = yield import('@components/popups/passkey');
            if (!disposed)
                add(yield createPasskey());
        }
        catch (_a) { }
    });
}
onMounted(() => __awaiter(void 0, void 0, void 0, function* () {
    i18nAdapter.subscribe(() => {
        languageVersion.value++;
        renderCaption();
    }, lifecycle);
    renderCaption();
    if (props.maxPasskeys instanceof Promise)
        max.value = yield props.maxPasskeys;
    else if (props.maxPasskeys !== undefined)
        max.value = props.maxPasskeys;
}));
onBeforeUnmount(() => {
    disposed = true;
    lifecycle.dispose();
});</script>

<template lang="pug">
div.passkeys-settings(data-testid="passkeys-settings")
  .sidebar-left-section-container
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .passkeys-header
            PasscodeLottie(name="key" :size="100")
            .passkeys-subtitle {{ t('Passkey.Subtitle') }}
          .passkeys-items
            .row.row-with-icon.row-clickable.hover-effect(
              v-for="passkey in payload.passkeys"
              :key="passkey.id"
              :class="{ 'is-disabled': disabled.has(passkey.id) }"
              :data-testid="'passkey-row-' + passkey.id"
              @click="remove(passkey)"
            )
              .row-icon.tgico(v-if="!passkey.software_emoji_id") {{ '🔑' }}
              .row-title-row.row-row
                .row-title.text-bold {{ passkey.name }}
                .row-subtitle {{ subtitle(passkey) }}
            button.btn-primary.primary.btn-transparent(
              v-if="IS_WEB_AUTHN_SUPPORTED && payload.passkeys.length < max"
              type="button"
              data-testid="passkey-create"
              @click="create"
            )
              span.tgico.button-icon + 
              | {{ t('Privacy.Passkey.Create') }}
          .passkey-caption(ref="captionHost" data-testid="passkey-caption")
</template>
