<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import cloneDOMRect from '@helpers/dom/cloneDOMRect';
import ListenerSetter from '@helpers/listenerSetter';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import CustomEmoji from '@components/popups/aiEditorPopup/CustomEmoji.vue';
import {showToneError} from '@components/popups/aiEditorPopup/controller';
import DsButton from '@/vue/common/DsButton.vue';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsStack from '@/vue/common/DsStack.vue';
import StandardCheckbox from '@/vue/common/StandardCheckbox.vue';
import StandardTextarea from '@/vue/common/StandardTextarea.vue';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});
const model = props.popupProps.model;
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = shallowRef(model.getSnapshot());
const emojiButton = shallowRef();
let unsubscribe;
let dropdown;
let dropdownListeners;
const titleId = computed(() => `${props.controller.getSnapshot().testId}-title`);

const canSubmit = computed(() => {
  snapshot.value;
  return model.canSubmit();
});

function t(key) {
  languageVersion.value;
  return i18n.t(key);
}

function update(key, event) {
  model.update({[key]: event.currentTarget.value});
}

async function submit() {
  const success = await model.submit();
  if(success) props.controller.hide();
  else void showToneError(props.popupProps.errorLangKey);
}

async function attachEmojiPicker() {
  const [{EmoticonsDropdown}, {default: EmojiTab}] = await Promise.all([
    import('@components/emoticonsDropdown'),
    import('@components/emoticonsDropdown/tabs/emoji')
  ]);
  if(!emojiButton.value) return;
  const emojiTab = new EmojiTab({
    managers: props.controller.managers,
    noPacks: false,
    noSearchGroups: false,
    noRegularEmoji: true,
    canUsePremiumEmojiAlways: true,
    onClick: (emoji) => {
      dropdown.toggle(false);
      if(!emoji.docId) {
        props.popupProps.onUnsupportedEmoji();
        return;
      }
      model.update({emojiId: emoji.docId});
    }
  });
  dropdown = new EmoticonsDropdown({
    tabsToRender: [emojiTab],
    customParentElement: document.body,
    getOpenPosition: () => {
      const rect = emojiButton.value.getBoundingClientRect();
      const position = cloneDOMRect(rect);
      position.top = rect.bottom + 8;
      return position;
    }
  });
  dropdownListeners = new ListenerSetter();
  dropdown.attachButtonListener(emojiButton.value, dropdownListeners);
  dropdown.setTextColor('primary-text-color');
}

onMounted(async() => {
  unsubscribe = model.subscribe((value) => {
    snapshot.value = value;
    props.controller.setLoading(value.loading);
  });
  i18n.subscribe(() => languageVersion.value++, lifecycle);
  await nextTick();
  if(!props.popupProps.disableEmojiPicker) await attachEmojiPicker();
});

onBeforeUnmount(() => {
  unsubscribe?.();
  dropdownListeners?.removeAll();
  dropdown?.hideAndDestroy();
  lifecycle.dispose();
  model.dispose();
});
</script>

<template lang="pug">
DsPopupLayout.ai-tone-popup-layout(gap="sm" data-testid="create-tone-popup-layout")
  template(#header="")
    header.ai-tone-popup-header
      button.popup-close.btn-icon(type="button" :aria-label="t('Close')" :disabled="snapshot.loading" @click="controller.requestClose()")
        DsIcon(name="close" size="lg")
      h2.popup-title(:id="titleId") {{ t(popupProps.titleLangKey) }}
  main.ai-tone-popup-body
    DsStack.ai-tone-emoji-header(direction="row" align="center" justify="center")
      button.ai-tone-emoji-button(
        ref="emojiButton"
        type="button"
        data-testid="create-tone-emoji"
        :aria-label="t('AiEditor.NewStyle.EmojiUnsupported')"
      )
        CustomEmoji(v-if="snapshot.emojiId" :controller="controller" :doc-id="snapshot.emojiId" :size="64" :renderer="popupProps.renderEmoji" @fail="model.update({emojiId: undefined})")
        DsIcon.ai-tone-emoji-icon(v-else="" name="ai_style_tone")

    label.ai-tone-field
      span {{ t('AiEditor.NewStyle.StyleName') }}
      input(
        autofocus
        type="text"
        data-testid="create-tone-name"
        :maxlength="popupProps.limits.title"
        :value="snapshot.styleName"
        :disabled="snapshot.loading"
        @input="update('styleName', $event)"
      )
      small {{ snapshot.styleName.length }}/{{ popupProps.limits.title }} · {{ t('AiEditor.NewStyle.StyleNameDescription') }}

    label.ai-tone-field
      span {{ t('AiEditor.NewStyle.Instructions') }}
      StandardTextarea(
        input-test-id="create-tone-instructions"
        :maxlength="popupProps.limits.instructions"
        :model-value="snapshot.instructions"
        :disabled="snapshot.loading"
        :aria-label="t('AiEditor.NewStyle.Instructions')"
        :rows="4"
        variant="plain"
        @update:model-value="model.update({instructions: $event})"
      )
      small {{ snapshot.instructions.length }}/{{ popupProps.limits.instructions }} · {{ t('AiEditor.NewStyle.InstructionsDescription') }}

    StandardCheckbox.ai-tone-author(
      input-test-id="create-tone-author"
      :checked="snapshot.displayAuthor"
      :disabled="snapshot.loading"
      @change="model.update({displayAuthor: $event})"
    )
      span.ai-tone-checkbox-text {{ t('AiEditor.NewStyle.AddLink') }}
    p.ai-tone-error(v-if="snapshot.error" role="alert") {{ t(popupProps.errorLangKey) }}
  template(#footer="")
    DsButton.ai-tone-submit(
      variant="primary"
      size="lg"
      full-width
      test-id="create-tone-submit"
      :disabled="!canSubmit"
      :loading="snapshot.loading"
      @click="submit"
    ) {{ t(popupProps.submitLangKey) }}
</template>

<style scoped>
.ai-tone-popup-layout {
  max-height: min(var(--ds-size-720), 100vh);
  padding: var(--ds-space-4);
  border-radius: var(--ds-radius-4xl);
}

.ai-tone-popup-header {
  display: flex;
  align-items: center;
  min-height: var(--ds-space-14);
}

.ai-tone-popup-body {
  overflow: auto;
  padding: 0 var(--ds-space-1) var(--ds-space-4);
}

.ai-tone-emoji-header {
  padding-block: var(--ds-space-4) var(--ds-space-4);
}

.ai-tone-emoji-button {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--ds-space-4);
  border: 0;
  border-radius: var(--ds-radius-round);
  background-color: var(--surface-color);
  cursor: pointer;
}

.ai-tone-emoji-icon {
  font-size: var(--ds-space-16);
}

.ai-tone-field {
  display: grid;
  gap: var(--ds-space-1-5);
  margin-bottom: var(--ds-space-4);
  font-weight: var(--font-weight-bold);
}

.ai-tone-field input {
  padding: var(--ds-space-3);
  border: var(--ds-border);
  border-radius: var(--ds-radius-lg);
  background: var(--surface-color);
  color: var(--primary-text-color);
  font: inherit;
}

.ai-tone-field small {
  color: var(--secondary-text-color);
  font-weight: var(--ds-weight-regular);
}

.ai-tone-author {
  margin: 0 auto;
  color: var(--secondary-text-color);
}

.ai-tone-checkbox-text {
  text-align: left;
  max-width: var(--ds-size-240);
}

.ai-tone-error {
  color: var(--danger-color);
  text-align: center;
}

.ai-tone-submit {
  border-radius: var(--ds-radius-pill);
}
</style>
