<script setup vapor>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {getIconContent} from '@components/icon';
import cloneDOMRect from '@helpers/dom/cloneDOMRect';
import ListenerSetter from '@helpers/listenerSetter';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import CustomEmoji from '@components/popups/aiEditorPopup/CustomEmoji.vue';
import {showToneError} from '@components/popups/aiEditorPopup/controller';
import styles from '@components/popups/aiEditorPopup/createTonePopup/styles.module.scss';
import shellStyles from '@/scss/modulePartials/tonePopupShell.module.scss';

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
.ai-tone-popup-layout(:class="shellStyles.popupContainer" data-testid="create-tone-popup-layout")
  header.ai-tone-popup-header(:class="shellStyles.popupHeader")
    button.popup-close.btn-icon(type="button" :aria-label="t('Close')" :disabled="snapshot.loading" @click="controller.requestClose()")
      span.tgico(aria-hidden="true") {{ getIconContent('close') }}
    h2.popup-title(:id="titleId") {{ t(popupProps.titleLangKey) }}
  main.ai-tone-popup-body(:class="styles.popupBody")
    .ai-tone-emoji-header(:class="styles.header")
      button(
        ref="emojiButton"
        type="button"
        :class="styles.emojiButton"
        data-testid="create-tone-emoji"
        :aria-label="t('AiEditor.NewStyle.EmojiUnsupported')"
      )
        CustomEmoji(v-if="snapshot.emojiId" :controller="controller" :doc-id="snapshot.emojiId" :size="64" :renderer="popupProps.renderEmoji" @fail="model.update({emojiId: undefined})")
        span.tgico(v-else="" :class="styles.emojiIcon" aria-hidden="true") {{ getIconContent('ai_style_tone') }}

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
      textarea(
        data-testid="create-tone-instructions"
        :maxlength="popupProps.limits.instructions"
        :value="snapshot.instructions"
        :disabled="snapshot.loading"
        @input="update('instructions', $event)"
      )
      small {{ snapshot.instructions.length }}/{{ popupProps.limits.instructions }} · {{ t('AiEditor.NewStyle.InstructionsDescription') }}

    label.ai-tone-author(:class="styles.checkboxContainer")
      input(
        type="checkbox"
        data-testid="create-tone-author"
        :checked="snapshot.displayAuthor"
        :disabled="snapshot.loading"
        @change="model.update({displayAuthor: $event.currentTarget.checked})"
      )
      span(:class="styles.checkboxText") {{ t('AiEditor.NewStyle.AddLink') }}
    p.ai-tone-error(v-if="snapshot.error" role="alert") {{ t(popupProps.errorLangKey) }}
  footer.ai-tone-popup-footer(:class="shellStyles.popupFooter")
    button.btn.primary(
      type="button"
      data-testid="create-tone-submit"
      :disabled="!canSubmit"
      @click="submit"
    ) {{ t(popupProps.submitLangKey) }}
</template>

<style lang="scss">
.ai-tone-popup-layout { display: flex; flex-direction: column; max-height: min(var(--ds-size-720), 100vh); }
.ai-tone-popup-header { display: flex; align-items: center; min-height: var(--ds-space-16); padding: var(--ds-space-3) var(--ds-space-4); }
.ai-tone-popup-body { overflow: auto; padding: 0 var(--ds-space-5) var(--ds-space-4); }
.ai-tone-field { display: grid; gap: var(--ds-space-1-5); margin-bottom: var(--ds-space-4); font-weight: var(--font-weight-bold); }
.ai-tone-field input,
.ai-tone-field textarea { padding: var(--ds-space-3); border: var(--ds-border); border-radius: var(--ds-radius-lg); background: var(--surface-color); color: var(--primary-text-color); font: inherit; }
.ai-tone-field textarea { min-height: var(--ds-size-112); resize: vertical; }
.ai-tone-field small { color: var(--secondary-text-color); font-weight: normal; }
.ai-tone-author { display: flex; gap: var(--ds-space-2); align-items: center; }
.ai-tone-error { color: var(--danger-color); text-align: center; }
.ai-tone-popup-footer { display: flex; justify-content: flex-end; padding: var(--ds-space-3) var(--ds-space-4) var(--ds-space-4); }
</style>
