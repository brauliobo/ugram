<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref} from 'vue';
import type {Passkey} from '@layer';
import type {LangPackKey} from '@lib/langPack';
import confirmationPopup from '@components/confirmationPopup';
import showPasskeyPopup, {createPasskey} from '@components/popups/passkey';
import IS_WEB_AUTHN_SUPPORTED from '@environment/webAuthn';
import {createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import type {PasskeyTabPayload, PasskeysManagers} from '@components/vueTabs/passcodeLockModel';
import PasscodeLottie from '@components/vueTabs/PasscodeLottie.vue';
import styles from '@components/sidebarLeft/tabs/passkeys.module.scss';

const props = defineProps<{
  payload: PasskeyTabPayload,
  managers?: PasskeysManagers,
  maxPasskeys?: number | Promise<number>,
  createPasskey?: () => Promise<Passkey>,
  showPasskeyPopup?: (onCreation?: (passkey: Passkey) => void) => void
}>();
const i18nAdapter = createI18nAdapter();
const accountManager = props.managers?.accountManager || createManagerAccess().get('appAccountManager');
const languageVersion = ref(0);
const max = ref(Number.POSITIVE_INFINITY);
const disabled = ref(new Set<string>());

function t(key: LangPackKey, args?: any[]) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function setPasskeys(next: (passkeys: Passkey[]) => Passkey[]) {
  props.payload.setPasskeys(next);
}

function subtitle(passkey: Passkey) {
  const created = t('Privacy.Passkey.Created', [new Date(passkey.date * 1000).toLocaleString()]);
  if(!passkey.last_usage_date) return created;
  return created + ' • ' + t('Privacy.Passkey.LastUsage', [new Date(passkey.last_usage_date * 1000).toLocaleString()]);
}

async function remove(passkey: Passkey) {
  try {
    await confirmationPopup({
      titleLangKey: 'Passkey.Deletion.Title',
      descriptionLangKey: 'Passkey.Deletion.Text',
      button: {langKey: 'Delete', isDanger: true}
    });
  } catch{
    return;
  }
  disabled.value = new Set(disabled.value).add(passkey.id);
  await accountManager.deletePasskey(passkey.id);
  setPasskeys((passkeys) => passkeys.filter((item) => item.id !== passkey.id));
}

function add(passkey: Passkey) {
  setPasskeys((passkeys) => [passkey, ...passkeys]);
}

function openCreationPopup() {
  (props.showPasskeyPopup || showPasskeyPopup)(add);
}

async function create() {
  try {
    add(await (props.createPasskey || createPasskey)());
  } catch{}
}

onMounted(async() => {
  i18nAdapter.subscribe(() => ++languageVersion.value, {disposed: false, onDispose: () => () => {}, dispose: () => {}} as any);
  if(props.maxPasskeys instanceof Promise) max.value = await props.maxPasskeys;
  else if(props.maxPasskeys !== undefined) max.value = props.maxPasskeys;
});

onBeforeUnmount(() => {});
</script>

<template lang="pug">
div.passkeys-settings(data-testid="passkeys-settings")
  .sidebar-left-section-container
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .passkeys-header
            PasscodeLottie(name="key" :size=\"100\")
            .passkeys-subtitle {{ t('Passkey.Subtitle') }}
          .passkeys-items
            .row.row-with-icon.row-clickable.hover-effect(
              v-for="passkey in payload.passkeys"
              :key="passkey.id"
              :class=\"{ 'is-disabled': disabled.has(passkey.id) }\"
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
          .passkey-caption {{ t('Privacy.Passkeys.Caption') }}
          button.link(type="button" data-testid="passkey-learn-more" @click="openCreationPopup") {{ t('Passkey.Create') }}
</template>
