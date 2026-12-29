<script setup>
import {nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import ButtonIcon from '@components/buttonIcon';
import wrapSticker from '@components/wrappers/sticker';
import {getMiddleware} from '@helpers/middleware';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import DsSwitch from '@/vue/common/DsSwitch.vue';
import {createEditTopicController} from '@components/vueTabs/editTopicModel';

const props = defineProps({
  tab: {type: Object, required: true},
  payload: {type: Object, required: true},
  managers: {type: Object, required: false},
  navigation: {type: Object, required: false}
});

const managerAccess = createManagerAccess();
function tryGetManager(name) {
  try {
    return managerAccess.get(name);
  } catch{
    return undefined;
  }
}

const managers = {
  messagesManager: props.managers?.messagesManager || tryGetManager('appMessagesManager'),
  dialogsStorage: props.managers?.dialogsStorage || tryGetManager('dialogsStorage'),
  stickersManager: props.managers?.stickersManager || props.managers?.appStickersManager || tryGetManager('appStickersManager'),
  emojiManager: props.managers?.emojiManager || props.managers?.appEmojiManager || tryGetManager('appEmojiManager')
};

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const previewStickerHost = ref(null);
const iconsGridRef = ref(null);
const previewMiddleware = getMiddleware();
const gridMiddleware = getMiddleware();
let saveButton;

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function notifyError(error) {
  console.error('edit topic error', error);
  void import('@components/toast').then(({toastNew}) => toastNew({langPackKey: 'Error.AnError'}));
}

const controller = createEditTopicController({
  managers,
  payload: props.payload,
  close: () => props.tab.close(),
  navigation: props.navigation,
  onError: notifyError
});

const snapshot = shallowRef(controller.getSnapshot());
const unsubscribe = controller.subscribe((next) => {
  snapshot.value = next;
});

function updateSaveButton() {
  if(!saveButton) {
    return;
  }
  const {validation, isLoading, isSaving} = snapshot.value;
  saveButton.classList.toggle('hide', !validation.canSave);
  saveButton.disabled = isLoading || isSaving || !validation.canSave;
}

function isColorSelected(colorValue) {
  return !snapshot.value.iconEmojiId && snapshot.value.iconColor === colorValue;
}

function isIconSelected(docId) {
  return !!snapshot.value.iconEmojiId && String(snapshot.value.iconEmojiId) === String(docId);
}

async function renderStickerInto(host, doc, size, middleware, play) {
  if(!host) {
    return;
  }
  host.replaceChildren();
  if(!doc) {
    return;
  }
  try {
    await wrapSticker({
      doc,
      div: host,
      width: size,
      height: size,
      play,
      loop: play,
      static: !play,
      isCustomEmoji: true,
      middleware
    });
  } catch{
    if(host.isConnected && doc.stickerEmojiRaw) {
      host.textContent = doc.stickerEmojiRaw;
    }
  }
}

async function renderPreviewSticker() {
  await nextTick();
  previewMiddleware.clean();
  const host = previewStickerHost.value;
  if(!host || !snapshot.value.selectedIconDoc) {
    host?.replaceChildren();
    return;
  }
  await renderStickerInto(host, snapshot.value.selectedIconDoc, 48, previewMiddleware.get(), true);
}

async function renderGridIcons() {
  await nextTick();
  gridMiddleware.clean();
  const grid = iconsGridRef.value;
  const docs = snapshot.value.defaultIcons;
  if(!grid || !docs.length) {
    return;
  }
  const mw = gridMiddleware.get();
  const docById = new Map(docs.map((doc) => [String(doc.id), doc]));
  const hosts = grid.querySelectorAll('[data-topic-icon-doc-id]');
  for(const host of hosts) {
    const doc = docById.get(host.dataset.topicIconDocId);
    if(doc) {
      void renderStickerInto(host, doc, 32, mw, false);
    }
  }
}

watch([snapshot, languageVersion], updateSaveButton, {immediate: true});
watch(() => [snapshot.value.iconEmojiId, snapshot.value.selectedIconDoc], () => void renderPreviewSticker());
watch(() => snapshot.value.defaultIcons, () => void renderGridIcons());

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

onMounted(() => {
  props.tab.container.classList.add('edit-topic-container');
  saveButton = ButtonIcon('check btn-confirm blue hide', {noRipple: true});
  saveButton.dataset.testid = 'edit-topic-save';
  saveButton.setAttribute('aria-label', t('Save'));
  saveButton.addEventListener('click', () => void controller.save());
  props.tab.header.append(saveButton);
  updateSaveButton();
  void controller.load();
});

onBeforeUnmount(() => {
  unsubscribe();
  controller.dispose();
  previewMiddleware.destroy();
  gridMiddleware.destroy();
  saveButton?.remove();
  props.tab.container.classList.remove('edit-topic-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.edit-topic-tab(data-testid="edit-topic-tab" :aria-busy="snapshot.isLoading || snapshot.isSaving")
  .sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content
        .edit-topic-icon-container
          button.edit-topic-icon(
            type="button"
            data-testid="edit-topic-icon"
            :class="{'has-custom-icon': !!snapshot.iconEmojiId}"
            :style="snapshot.iconEmojiId ? undefined : {backgroundColor: snapshot.iconHex}"
            :disabled="snapshot.isEditing || snapshot.isGeneral"
            @click="controller.cycleColor()"
          )
            span.edit-topic-icon-sticker(
              v-if="snapshot.iconEmojiId && snapshot.selectedIconDoc"
              ref="previewStickerHost"
              aria-hidden="true"
            )
            span.edit-topic-icon-letter(v-else="") {{ snapshot.abbreviation }}
        .input-wrapper
          .input-field
            input.input-field-input(
              id="edit-topic-name"
              type="text"
              maxlength="70"
              required
              autocomplete="off"
              data-testid="edit-topic-name"
              :value="snapshot.title"
              :aria-invalid="!!snapshot.title && !snapshot.validation.titleValid"
              @input="controller.setTitle($event.currentTarget.value)"
            )
            .input-field-border
            label(for="edit-topic-name") {{ t('ForumTopic.Name.Placeholder') }}
        .row.row-with-padding(v-if="snapshot.isGeneral && snapshot.isEditing" data-testid="edit-topic-hidden")
          .row-title-row.row-row
            .row-title {{ t('EditTopicHide') }}
            .row-title.row-title-right
              DsSwitch(
                :checked="snapshot.showInTopics"
                :aria-label="t('EditTopicHide')"
                test-id="edit-topic-show-in-topics"
                @change="controller.setShowInTopics"
              )
  .sidebar-left-section-caption.sidebar-left-section-content(v-if="snapshot.isGeneral") {{ t('EditTopicHideInfo') }}
  template(v-else="")
    .sidebar-left-section-container(data-testid="edit-topic-icon-picker")
      .sidebar-left-section
        .sidebar-left-section-name {{ t('SetColor') }}
        .sidebar-left-section-content
          .edit-topic-colors(data-testid="edit-topic-colors" role="group" :aria-label="t('SetColor')")
            button.edit-topic-color-swatch(
              v-for="option in snapshot.colorOptions"
              :key="option.value"
              type="button"
              :data-testid="`edit-topic-color-${option.hex.slice(1)}`"
              :class="{'is-selected': isColorSelected(option.value)}"
              :style="{backgroundColor: option.hex}"
              :aria-label="option.hex"
              :aria-pressed="isColorSelected(option.value) ? 'true' : 'false'"
              :disabled="snapshot.isEditing"
              @click="controller.setIconColor(option.value)"
            )
    .sidebar-left-section-container
      .sidebar-left-section
        .sidebar-left-section-name {{ t('CreateTopicTitle') }}
        .sidebar-left-section-content
          .edit-topic-icons-grid(ref="iconsGridRef" data-testid="edit-topic-icons-grid")
            button.edit-topic-icon-option(
              type="button"
              data-testid="edit-topic-icon-default"
              :class="{'is-selected': !snapshot.iconEmojiId}"
              :aria-pressed="!snapshot.iconEmojiId ? 'true' : 'false'"
              @click="controller.selectIconEmoji(0)"
            )
              span.edit-topic-icon-bubble(:style="{backgroundColor: snapshot.iconHex}") {{ snapshot.abbreviation }}
            button.edit-topic-icon-option(
              v-for="doc in snapshot.defaultIcons"
              :key="doc.id"
              type="button"
              :data-testid="`edit-topic-icon-option-${doc.id}`"
              :class="{'is-selected': isIconSelected(doc.id)}"
              :aria-pressed="isIconSelected(doc.id) ? 'true' : 'false'"
              @click="controller.selectIconEmoji(doc)"
            )
              span.edit-topic-icon-tile-media(:data-topic-icon-doc-id="String(doc.id)" aria-hidden="true")
                | {{ doc.stickerEmojiRaw || '' }}
</template>

<style scoped>
.edit-topic-icon-container {
  display: flex;
  justify-content: center;
  padding-block: var(--ds-space-3) var(--ds-space-4);
}

.edit-topic-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-space-14);
  height: var(--ds-space-14);
  border: 0;
  border-radius: var(--ds-radius-round);
  color: var(--ds-text-on-accent);
  font-size: var(--ds-text-2xl);
  font-weight: var(--ds-weight-semibold);
  cursor: pointer;
  overflow: hidden;
  transition: transform var(--ds-duration-fast) var(--ds-ease-standard);
}

.edit-topic-icon.has-custom-icon {
  background: var(--ds-surface-subtle);
}

.edit-topic-icon:disabled {
  cursor: default;
}

.edit-topic-icon-sticker {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-space-12);
  height: var(--ds-space-12);
}

.edit-topic-colors {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-2);
  padding-block: var(--ds-space-2);
}

.edit-topic-color-swatch {
  width: var(--ds-space-8);
  height: var(--ds-space-8);
  padding: 0;
  border: var(--ds-border-width-medium) solid transparent;
  border-radius: var(--ds-radius-round);
  cursor: pointer;
  transition:
    transform var(--ds-duration-fast) var(--ds-ease-standard),
    box-shadow var(--ds-duration-fast) var(--ds-ease-standard);
}

.edit-topic-color-swatch.is-selected {
  box-shadow: var(--ds-ring-accent);
  transform: scale(1.08);
}

.edit-topic-color-swatch:disabled {
  opacity: var(--ds-opacity-disabled);
  cursor: default;
}

.edit-topic-icons-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(var(--ds-space-11), 1fr));
  gap: var(--ds-space-2);
  padding-block: var(--ds-space-2);
}

.edit-topic-icon-option {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-space-11);
  height: var(--ds-space-11);
  padding: 0;
  border: var(--ds-border-width-medium) solid transparent;
  border-radius: var(--ds-radius-lg);
  background: transparent;
  cursor: pointer;
  transition:
    background-color var(--ds-duration-fast) var(--ds-ease-standard),
    border-color var(--ds-duration-fast) var(--ds-ease-standard);
}

.edit-topic-icon-option:hover {
  background: var(--ds-surface-hover);
}

.edit-topic-icon-option.is-selected {
  border-color: var(--primary-color);
  background: var(--ds-surface-subtle);
}

.edit-topic-icon-bubble {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-space-8);
  height: var(--ds-space-8);
  border-radius: var(--ds-radius-round);
  color: var(--ds-text-on-accent);
  font-size: var(--ds-text-md);
  font-weight: var(--ds-weight-semibold);
}

.edit-topic-icon-tile-media {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-space-8);
  height: var(--ds-space-8);
  font-size: var(--ds-text-xl);
}
</style>
