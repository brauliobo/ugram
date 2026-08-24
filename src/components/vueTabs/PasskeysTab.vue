<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref} from 'vue';
import type {Passkey} from '@layer';
import I18n, {type LangPackKey} from '@lib/langPack';
import IS_WEB_AUTHN_SUPPORTED from '@environment/webAuthn';
import anchorCallback from '@helpers/dom/anchorCallback';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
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
const lifecycle = createAdapterLifecycle();
const accountManager = props.managers?.accountManager || createManagerAccess().get('appAccountManager');
const languageVersion = ref(0);
const max = ref(Number.POSITIVE_INFINITY);
const disabled = ref(new Set<string>());
const captionHost = ref<HTMLDivElement>();
let disposed = false;

function t(key: LangPackKey, args?: any[]) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function renderCaption() {
  if(!captionHost.value) return;

  const learnMore = anchorCallback(() => {
    void openCreationPopup();
  });
  const content = I18n.format('Privacy.Passkeys.Caption', false, [learnMore]) as (Node | string)[];
  captionHost.value.replaceChildren(...content);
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
  const {default: confirmationPopup} = await import('@components/confirmationPopup');
  if(disposed) return;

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

async function openCreationPopup() {
  if(props.showPasskeyPopup) {
    props.showPasskeyPopup(add);
    return;
  }

  const {default: showPasskeyPopup} = await import('@components/popups/passkey');
  if(!disposed) showPasskeyPopup(add);
}

async function create() {
  try {
    if(props.createPasskey) {
      add(await props.createPasskey());
      return;
    }

    const {createPasskey} = await import('@components/popups/passkey');
    if(!disposed) add(await createPasskey());
  } catch{}
}

onMounted(async() => {
  i18nAdapter.subscribe(() => {
    languageVersion.value++;
    renderCaption();
  }, lifecycle);
  renderCaption();
  if(props.maxPasskeys instanceof Promise) max.value = await props.maxPasskeys;
  else if(props.maxPasskeys !== undefined) max.value = props.maxPasskeys;
});

onBeforeUnmount(() => {
  disposed = true;
  lifecycle.dispose();
});
</script>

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
