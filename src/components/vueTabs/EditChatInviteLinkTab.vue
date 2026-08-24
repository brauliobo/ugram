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
import { createAdapterLifecycle, createI18nAdapter, createManagerAccess } from '@/vue/adapters';
import { createEditChatInviteLinkController } from '@components/vueTabs/editChatInviteLinkModel';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: true },
    managers: { type: Object, required: false },
    config: { type: Object, required: false },
    onFinish: { type: Function, required: false }
});
const managerAccess = props.managers ? undefined : createManagerAccess(props.tab.managers);
const managers = props.managers || {
    appChatsManager: managerAccess.get('appChatsManager'),
    appChatInvitesManager: managerAccess.get('appChatInvitesManager')
};
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const isBroadcast = ref(false);
const isLoading = ref(true);
const isSaving = ref(false);
const title = ref('');
const expiration = ref('');
const usageLimit = ref('');
const requestNeeded = ref(false);
const paid = ref(false);
const stars = ref('');
let saveButton;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function toDateInput(timestamp) {
    if (!timestamp)
        return '';
    const date = new Date(timestamp * 1000);
    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}
function fromDateInput(value) {
    if (!value)
        return undefined;
    const timestamp = Math.floor(new Date(value).getTime() / 1000);
    return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : undefined;
}
function currentDraft() {
    return {
        title: title.value,
        expireDate: fromDateInput(expiration.value),
        usageLimit: usageLimit.value ? Number(usageLimit.value) : undefined,
        requestNeeded: requestNeeded.value,
        stars: paid.value && stars.value ? Number(stars.value) : undefined
    };
}
const controller = createEditChatInviteLinkController({
    payload: props.payload,
    managers,
    config: props.config,
    close: () => props.tab.close(),
    onFinish: props.onFinish,
    onError: (error) => console.error('edit invite link error', error)
});
const isDirty = computed(() => controller.isDirty(currentDraft()));
function updateSaveButton() {
    if (!saveButton)
        return;
    saveButton.classList.toggle('hide', !isDirty.value || isLoading.value);
    saveButton.disabled = isSaving.value || isLoading.value || !title.value.trim();
    saveButton.setAttribute('aria-label', t('Save'));
}
function load() {
    return __awaiter(this, void 0, void 0, function* () {
        const initial = controller.getInitialDraft();
        title.value = initial.title;
        expiration.value = toDateInput(initial.expireDate);
        usageLimit.value = initial.usageLimit ? String(initial.usageLimit) : '';
        requestNeeded.value = initial.requestNeeded;
        paid.value = !!initial.stars;
        stars.value = initial.stars ? String(initial.stars) : '500';
        isBroadcast.value = yield managers.appChatsManager.isBroadcast(props.payload.chatId);
        if (!lifecycle.disposed) {
            isLoading.value = false;
            updateSaveButton();
        }
    });
}
function save() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!isDirty.value || isSaving.value || !title.value.trim())
            return;
        isSaving.value = true;
        updateSaveButton();
        try {
            yield controller.save(currentDraft());
        }
        finally {
            isSaving.value = false;
            updateSaveButton();
        }
    });
}
watch([isDirty, isLoading, isSaving, languageVersion], updateSaveButton, { immediate: true });
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
onMounted(() => {
    props.tab.container.classList.add('edit-peer-container', 'edit-invite-link-container');
    saveButton = ButtonIcon('check blue', { noRipple: true });
    saveButton.dataset.testid = 'edit-chat-invite-link-save';
    saveButton.addEventListener('click', () => void save());
    props.tab.header.append(saveButton);
    void load().catch((error) => {
        console.error('load edit invite link error', error);
        isLoading.value = false;
        updateSaveButton();
    });
});
onBeforeUnmount(() => {
    saveButton === null || saveButton === void 0 ? void 0 : saveButton.remove();
    controller.dispose();
    props.tab.container.classList.remove('edit-peer-container', 'edit-invite-link-container');
    lifecycle.dispose();
});</script>

<template lang="pug">
div.edit-chat-invite-link-tab(data-testid="edit-chat-invite-link-tab" :data-ready="!isLoading")
  .sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content
        .input-wrapper
          .input-field
            input.input-field-input(
              id="edit-chat-invite-link-title"
              type="text"
              maxlength="32"
              autocomplete="off"
              data-testid="edit-chat-invite-link-title"
              v-model="title"
            )
            .input-field-border
            label(for="edit-chat-invite-link-title") {{ t('LinkNameHint') }}
  .sidebar-left-section-caption.sidebar-left-section-content {{ t('LinkNameHelp') }}
  .sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content
        label.row.row-with-padding
          .row-title-row.row-row
            .row-title {{ t('EditInvitation.ExpiryDate') }}
          input.input-field-input.edit-chat-invite-link-expiry(
            type="datetime-local"
            data-testid="edit-chat-invite-link-expiry"
            v-model="expiration"
          )
        label.row.row-with-padding
          .row-title-row.row-row
            .row-title {{ t('EditInvitation.NumberOfUsers') }}
          input.input-field-input.edit-chat-invite-link-limit(
            type="number"
            min="0"
            max="9999"
            data-testid="edit-chat-invite-link-limit"
            v-model="usageLimit"
          )
  .sidebar-left-section-caption.sidebar-left-section-content {{ t('UsesLimitHelp') }}
  .sidebar-left-section-container(v-if="isBroadcast")
    .sidebar-left-section
      .sidebar-left-section-content
        label.row.row-with-padding.row-with-toggle
          .row-title-row.row-row
            .row-title {{ t('ApproveNewMembers') }}
          input(type="checkbox" data-testid="edit-chat-invite-link-request-needed" v-model="requestNeeded")
        label.row.row-with-padding.row-with-toggle(v-if="!payload.invite")
          .row-title-row.row-row
            .row-title {{ t('InviteLink.Subscription.Title') }}
          input(type="checkbox" data-testid="edit-chat-invite-link-paid" v-model="paid")
        .input-wrapper(v-if="paid && !payload.invite")
          .input-field
            input.input-field-input(
              type="number"
              min="1"
              :max="config?.starsSubscriptionAmountMax"
              data-testid="edit-chat-invite-link-stars"
              v-model="stars"
            )
            .input-field-border
            label(for="edit-chat-invite-link-stars") {{ t('InviteLink.Subscription.Placeholder') }}
</template>
