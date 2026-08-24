<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import ButtonIcon from '@components/buttonIcon';
import { GENERAL_TOPIC_ID, TOPIC_COLORS } from '@appManagers/constants';
import getAbbreviation from '@lib/richTextProcessor/getAbbreviation';
import { createAdapterLifecycle, createI18nAdapter, createManagerAccess } from '@/vue/adapters';
import { createEditTopicController, validateEditTopicDraft } from '@components/vueTabs/editTopicModel';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: true },
    managers: { type: Object, required: false },
    navigation: { type: Object, required: false }
});
const managerAccess = createManagerAccess();
const managers = props.managers || {
    messagesManager: managerAccess.get('appMessagesManager'),
    dialogsStorage: managerAccess.get('dialogsStorage')
};
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const title = ref('');
const iconColor = ref(TOPIC_COLORS[0]);
const iconEmojiId = ref();
const hidden = ref(false);
const original = ref();
const isLoading = ref(true);
const isSaving = ref(false);
const languageVersion = ref(0);
let saveButton;
const isGeneral = props.payload.threadId === GENERAL_TOPIC_ID;
const validation = computed(() => validateEditTopicDraft({
    title: title.value,
    iconColor: iconColor.value,
    iconEmojiId: iconEmojiId.value,
    hidden: isGeneral ? hidden.value : undefined
}, original.value));
const iconText = computed(() => iconEmojiId.value ? '✨' : getAbbreviation(title.value, true).text || 'A');
const iconBackground = computed(() => '#' + iconColor.value.toString(16));
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function currentDraft() {
    return {
        title: title.value,
        iconColor: iconColor.value,
        iconEmojiId: iconEmojiId.value,
        hidden: isGeneral ? hidden.value : undefined
    };
}
function updateSaveButton() {
    if (!saveButton)
        return;
    saveButton.classList.toggle('hide', !validation.value.canSave);
    saveButton.disabled = isLoading.value || isSaving.value || !validation.value.canSave;
}
function cycleColor() {
    if (props.payload.threadId || iconEmojiId.value)
        return;
    const index = TOPIC_COLORS.indexOf(iconColor.value);
    iconColor.value = TOPIC_COLORS[(index + 1) % TOPIC_COLORS.length];
}
function save() {
    return __awaiter(this, void 0, void 0, function* () {
        if (isSaving.value || !validation.value.canSave)
            return;
        isSaving.value = true;
        try {
            yield controller.save(currentDraft(), original.value);
        }
        finally {
            isSaving.value = false;
            updateSaveButton();
        }
    });
}
const controller = createEditTopicController({
    managers,
    payload: props.payload,
    close: () => props.tab.close(),
    navigation: props.navigation,
    onError: (error) => console.error('edit topic error', error)
});
function load() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!props.payload.threadId) {
            isLoading.value = false;
            updateSaveButton();
            return;
        }
        const topic = yield managers.dialogsStorage.getForumTopic(props.payload.peerId, props.payload.threadId);
        if (lifecycle.disposed)
            return;
        original.value = topic;
        title.value = topic.title;
        iconColor.value = topic.icon_color;
        iconEmojiId.value = topic.icon_emoji_id;
        hidden.value = !topic.pFlags.hidden;
        isLoading.value = false;
        updateSaveButton();
    });
}
watch([validation, isLoading, isSaving, languageVersion], updateSaveButton, { immediate: true });
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
onMounted(() => {
    props.tab.container.classList.add('edit-topic-container');
    saveButton = ButtonIcon('check btn-confirm blue hide', { noRipple: true });
    saveButton.dataset.testid = 'edit-topic-save';
    saveButton.setAttribute('aria-label', t('Save'));
    saveButton.addEventListener('click', () => void save());
    props.tab.header.append(saveButton);
    void load().catch((error) => {
        console.error('load edit topic error', error);
        isLoading.value = false;
    });
});
onBeforeUnmount(() => {
    controller.dispose();
    saveButton === null || saveButton === void 0 ? void 0 : saveButton.remove();
    props.tab.container.classList.remove('edit-topic-container');
    lifecycle.dispose();
});</script>

<template lang="pug">
div.edit-topic-tab(data-testid="edit-topic-tab" :aria-busy="isLoading || isSaving")
  .sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content
        .edit-topic-icon-container
          button.edit-topic-icon(
            type="button"
            data-testid="edit-topic-icon"
            :style="{backgroundColor: iconBackground}"
            :disabled="!!payload.threadId"
            @click="cycleColor"
          ) {{ iconText }}
        .input-wrapper
          .input-field
            input.input-field-input(
              id="edit-topic-name"
              type="text"
              maxlength="70"
              required
              autocomplete="off"
              data-testid="edit-topic-name"
              v-model="title"
              :aria-invalid="!!title && !validation.titleValid"
            )
            .input-field-border
            label(for="edit-topic-name") {{ t('ForumTopic.Name.Placeholder') }}
        label.row.row-clickable.hover-effect.row-with-padding(v-if="isGeneral && payload.threadId" data-testid="edit-topic-hidden")
          input(type="checkbox" v-model="hidden")
          .row-title-row.row-row
            .row-title {{ t('EditTopicHide') }}
  .sidebar-left-section-caption.sidebar-left-section-content(v-if="!isGeneral") {{ t('EditTopicHideInfo') }}
</template>
