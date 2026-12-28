<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import {toastNew} from '@components/toast';
import StickerMedia from '@components/vueTabs/StickerMedia.vue';
import {createQuickReactionController} from '@components/vueTabs/quickReactionController';

const props = defineProps({
  controllerFactory: {type: Function, required: false},
  eventSource: {type: Object, required: false},
  managers: {type: Object, required: false},
  onError: {type: Function, required: false}
});

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managerAccess = createManagerAccess();
const reactionsManager = props.managers?.appReactionsManager || managerAccess.get('appReactionsManager');
const stickersManager = props.managers?.appStickersManager || managerAccess.get('appStickersManager');
const languageVersion = ref(0);
const handleError = props.onError || (() => toastNew({langPackKey: 'Error.AnError'}));
const controller = (props.controllerFactory || createQuickReactionController)({
  eventSource: props.eventSource,
  manager: reactionsManager,
  onError: handleError
});
const snapshot = ref(controller.getSnapshot());
const unsubscribe = controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
const isRTL = computed(() => {
  languageVersion.value;
  return i18nAdapter.getSnapshot().isRTL;
});

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

i18nAdapter.subscribe(() => languageVersion.value++, lifecycle);

onMounted(() => void controller.load());
onBeforeUnmount(() => {
  unsubscribe();
  controller.dispose();
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.quick-reaction-settings(
  data-testid="quick-reaction-settings"
  :aria-busy="snapshot.isLoading"
  :data-error="snapshot.error ? 'true' : 'false'"
  :dir="isRTL ? 'rtl' : 'ltr'"
)
  .sidebar-left-section-container
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .quick-reaction-loading(v-if="snapshot.isLoading" data-testid="quick-reaction-loading" role="status")
            span {{ t('Loading') }}
          .quick-reaction-error(v-else-if="snapshot.error" data-testid="quick-reaction-error" role="alert")
            span {{ t('Error.AnError') }}
            button.btn-primary.btn-color-primary(type="button" data-testid="quick-reaction-retry" @click="controller.load") {{ t('Retry') }}
          form(v-else :aria-busy="snapshot.isSaving" data-testid="quick-reaction-options")
            label.row.no-subtitle.row-clickable.hover-effect.row-with-padding(
              v-for="reaction in snapshot.reactions"
              :key="reaction.reaction"
              :data-reaction="reaction.reaction"
              data-testid="quick-reaction-option"
            )
              .radio-field.radio-field-right
                input(
                  type="radio"
                  name="quick-reaction"
                  :value="reaction.reaction"
                  :checked="snapshot.selectedReaction === reaction.reaction"
                  :aria-label="reaction.title"
                  @change="controller.selectReaction(reaction.reaction)"
                )
                .radio-field-main.quick-reaction-title {{ reaction.title }}
              StickerMedia.quick-reaction-sticker(
                :document="reaction.static_icon"
                :manager="stickersManager"
                :size="32"
                :autoplay="false"
                group="none"
              )
</template>

<style scoped>
.quick-reaction-settings form {
  margin: 0;
}

.quick-reaction-settings .row {
  min-height: var(--ds-space-12);
}

.quick-reaction-settings .radio-field {
  min-width: 0;
}

.quick-reaction-title {
  min-width: 0;
  font-size: var(--type-body-size);
  line-height: var(--type-body-line-height);
}

.quick-reaction-sticker {
  margin-inline: 0 var(--ds-space-3) !important;
}

.quick-reaction-settings[dir="rtl"] .quick-reaction-sticker {
  margin-inline: var(--ds-space-3) 0 !important;
}

.quick-reaction-loading,
.quick-reaction-error {
  display: grid;
  gap: var(--ds-space-3);
  min-height: var(--ds-space-16);
  place-items: center;
  text-align: center;
}
</style>
