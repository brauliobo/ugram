<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref} from 'vue';
import type {LangPackKey} from '@lib/langPack';
import {getIconContent} from '@components/icon';
import type {ChatBackgroundState, ChatBackgroundTabBridge} from '@components/vueTabs/chatBackgroundModel';
import {createChatBackgroundController} from '@components/vueTabs/chatBackgroundModel';
import {
  createAdapterLifecycle,
  createI18nAdapter
} from '@/vue/adapters';

const props = defineProps<{
  tab: ChatBackgroundTabBridge,
  openColor: () => void
}>();

const i18nAdapter = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const gridHost = ref<HTMLDivElement>();
const state = ref<ChatBackgroundState>({
  loaded: false,
  blurChecked: false,
  blurDisabled: true
});
let controller: ReturnType<typeof createChatBackgroundController> | undefined;

i18nAdapter.subscribe(() => {
  languageVersion.value += 1;
}, lifecycle);

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function onBlurChange(event: Event) {
  const checked = (event.currentTarget as HTMLInputElement).checked;
  void controller?.setBlur(checked);
}

onMounted(() => {
  if(!gridHost.value) return;
  controller = createChatBackgroundController({
    tab: props.tab,
    grid: gridHost.value,
    onStateChange: (nextState) => {
      state.value = nextState;
    }
  });
  controller.mount();
});

onBeforeUnmount(() => {
  controller?.dispose();
  controller = undefined;
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.chat-background-settings(data-testid="chat-background-settings")
  .sidebar-left-section-container
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          button.btn-primary.btn-transparent.chat-background-action(type="button" data-testid="chat-background-upload" @click="controller?.upload()")
            span.tgico.button-icon.cameraadd {{ getIconContent('cameraadd') }}
            | {{ t('ChatBackground.UploadWallpaper') }}
          button.btn-primary.btn-transparent.chat-background-action(type="button" data-testid="chat-background-color" @click="props.openColor")
            span.tgico.button-icon.colorize {{ getIconContent('colorize') }}
            | {{ t('SetColor') }}
          button.btn-primary.btn-transparent.chat-background-action(type="button" data-testid="chat-background-reset" @click="controller?.reset()")
            span.tgico.button-icon.favourites {{ getIconContent('favourites') }}
            | {{ t('Appearance.Reset') }}
          .row.no-subtitle
            label.checkbox-field.row-checkbox-field(:class="{'checkbox-disabled': state.blurDisabled}")
              input.checkbox-field-input(
                type="checkbox"
                data-testid="chat-background-blur"
                :checked="state.blurChecked"
                :disabled="state.blurDisabled"
                :aria-label="t('ChatBackground.Blur')"
                @change="onBlurChange"
              )
              .checkbox-box
                svg.checkbox-box-check(viewBox="0 0 24 24")
                  use(href="#check" x="-1")
                .checkbox-box-background
                .checkbox-box-border
              span.checkbox-caption {{ t('ChatBackground.Blur') }}
  .chat-background-grid(data-testid="chat-background-grid" :aria-busy="!state.loaded" v-show="state.loaded")
    div.search-super-content-media-grid(ref="gridHost")
</template>
