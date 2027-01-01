<script setup>import {onBeforeUnmount, onMounted, ref} from 'vue';
import Button from '@/vue/common/buttons/Button.vue';
import {createChatBackgroundController} from '@components/vueTabs/chatBackgroundModel';
import {createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter} from '@/vue/adapters';
const props = defineProps({
    tab: {type: Object, required: true},
    openColor: {type: Function, required: true},
    controllerFactory: {type: Function, default: createChatBackgroundController},
    settingsAdapter: {type: Object, default: undefined}
});
const i18nAdapter = createI18nAdapter();
const settingsAdapter = props.settingsAdapter || createAppSettingsAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const gridHost = ref();
const state = ref({
    loaded: false,
    blurChecked: false,
    blurDisabled: true
});
let controller;
i18nAdapter.subscribe(() => {
    languageVersion.value += 1;
}, lifecycle);
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function onBlurChange(event) {
    const checked = event.currentTarget.checked;
    void (controller === null || controller === void 0 ? void 0 : controller.setBlur(checked));
}
onMounted(() => {
    if(!gridHost.value)
        return;
    controller = props.controllerFactory({
        tab: props.tab,
        grid: gridHost.value,
        settingsAdapter,
        onStateChange: (nextState) => {
            state.value = nextState;
        }
    });
    controller.subscribeSettings(lifecycle);
    controller.mount();
});
onBeforeUnmount(() => {
    controller === null || controller === void 0 ? void 0 : controller.dispose();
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
          Button.btn-primary.btn-transparent.chat-background-action(variant="ghost" icon="cameraadd" test-id="chat-background-upload" @click="controller?.upload()") {{ t('ChatBackground.UploadWallpaper') }}
          Button.btn-primary.btn-transparent.chat-background-action(variant="ghost" icon="colorize" test-id="chat-background-color" @click="props.openColor") {{ t('SetColor') }}
          Button.btn-primary.btn-transparent.chat-background-action(variant="ghost" icon="favourites" test-id="chat-background-reset" @click="controller?.reset()") {{ t('Appearance.Reset') }}
          Button.chat-background-action(v-if="state.canSave" variant="ghost" icon="saved" @click="controller.save()") {{ t('SaveWallpaper') }}
          Button.chat-background-action(variant="ghost" icon="clouddownload" @click="controller.sync()") {{ t('SyncWallpapers') }}
          Button.chat-background-action(variant="ghost" icon="delete" @click="controller.resetAll()") {{ t('ResetAllBackgrounds') }}
          span(v-if="state.pending" role="status") {{ t('Loading') }}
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
