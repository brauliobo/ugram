<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import cloneDOMRect from '@helpers/dom/cloneDOMRect';
import ListenerSetter from '@helpers/listenerSetter';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import CustomEmoji from '@components/popups/aiEditorPopup/CustomEmoji.vue';
import {showToneError} from '@components/popups/aiEditorPopup/controller';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import TextField from '@/vue/common/inputs/TextField.vue';
import Checkbox from '@/vue/common/inputs/Checkbox.vue';
import Textarea from '@/vue/common/inputs/Textarea.vue';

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
  const emojiButtonEl = emojiButton.value?.$el || emojiButton.value;
  if(!emojiButtonEl) return;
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
      const target = emojiButton.value?.$el || emojiButton.value;
      const rect = target.getBoundingClientRect();
      const position = cloneDOMRect(rect);
      position.top = rect.bottom + 8;
      return position;
    }
  });
  dropdownListeners = new ListenerSetter();
  dropdown.attachButtonListener(emojiButtonEl, dropdownListeners);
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
PopupLayout.ai-tone-popup-layout(gap="sm" data-testid="create-tone-popup-layout")
  template(#header="")
    header.ai-tone-popup-header
      Button.popup-close(variant="subtle" size="md" icon="close" icon-size="lg" icon-only :aria-label="t('Close')" :disabled="snapshot.loading" @click="controller.requestClose()")
      h2.popup-title(:id="titleId") {{ t(popupProps.titleLangKey) }}
  main.ai-tone-popup-body
    Stack.ai-tone-emoji-header(direction="row" align="center" justify="center")
      Button.ai-tone-emoji-button(
        ref="emojiButton"
        variant="subtle"
        test-id="create-tone-emoji"
        :aria-label="t('AiEditor.NewStyle.EmojiUnsupported')"
      )
        CustomEmoji(v-if="snapshot.emojiId" :controller="controller" :doc-id="snapshot.emojiId" :size="64" :renderer="popupProps.renderEmoji" @fail="model.update({emojiId: undefined})")
        Icon.ai-tone-emoji-icon(v-else="" name="ai_style_tone")

    TextField.ai-tone-field(
      autofocus
      input-test-id="create-tone-name"
      :label="t('AiEditor.NewStyle.StyleName')"
      :maxlength="popupProps.limits.title"
      :model-value="snapshot.styleName"
      :disabled="snapshot.loading"
      :hint="`${snapshot.styleName.length}/${popupProps.limits.title} · ${t('AiEditor.NewStyle.StyleNameDescription')}`"
      @update:model-value="model.update({styleName: $event})"
    )

    label.ai-tone-field
      span {{ t('AiEditor.NewStyle.Instructions') }}
      Textarea(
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

    Checkbox.ai-tone-author(
      input-test-id="create-tone-author"
      :checked="snapshot.displayAuthor"
      :disabled="snapshot.loading"
      @change="model.update({displayAuthor: $event})"
    )
      span.ai-tone-checkbox-text {{ t('AiEditor.NewStyle.AddLink') }}
    StateBlock(v-if="snapshot.error" kind="error" compact :message="t(popupProps.errorLangKey)")
  template(#footer="")
    Button.ai-tone-submit(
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

.ai-tone-submit {
  border-radius: var(--ds-radius-pill);
}
</style>
