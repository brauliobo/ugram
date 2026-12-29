<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import {createEditChatInviteLinkController} from '@components/vueTabs/editChatInviteLinkModel';
import DsFab from '@/vue/common/DsFab.vue';
import DsTextField from '@/vue/common/DsTextField.vue';
import StandardDateTimeInput from '@/vue/common/StandardDateTimeInput.vue';
const props = defineProps({
    tab: {type: Object, required: true},
    payload: {type: Object, required: true},
    managers: {type: Object, required: false},
    config: {type: Object, required: false},
    onFinish: {type: Function, required: false}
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
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function toDateInput(timestamp) {
    if(!timestamp)
        return '';
    const date = new Date(timestamp * 1000);
    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}
function fromDateInput(value) {
    if(!value)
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
async function load() {
    const initial = controller.getInitialDraft();
    title.value = initial.title;
    expiration.value = toDateInput(initial.expireDate);
    usageLimit.value = initial.usageLimit ? String(initial.usageLimit) : '';
    requestNeeded.value = initial.requestNeeded;
    paid.value = !!initial.stars;
    stars.value = initial.stars ? String(initial.stars) : '500';
    isBroadcast.value = await managers.appChatsManager.isBroadcast(props.payload.chatId);
    if(!lifecycle.disposed) {
        isLoading.value = false;
    }
}
async function save() {
    if(!isDirty.value || isSaving.value || !title.value.trim())
        return;
    isSaving.value = true;
    try {
        await controller.save(currentDraft());
    }
    finally {
        isSaving.value = false;
    }
}
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
onMounted(() => {
    props.tab.container.classList.add('edit-peer-container', 'edit-invite-link-container');
    void load().catch((error) => {
        console.error('load edit invite link error', error);
        isLoading.value = false;
    });
});
onBeforeUnmount(() => {
    controller.dispose();
    props.tab.container.classList.remove('edit-peer-container', 'edit-invite-link-container');
    lifecycle.dispose();
});
</script>

<template lang="pug">
div.edit-chat-invite-link-tab(data-testid="edit-chat-invite-link-tab" :data-ready="!isLoading")
  .sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content
        .input-wrapper
          DsTextField(
            input-id="edit-chat-invite-link-title"
            input-test-id="edit-chat-invite-link-title"
            :label="t('LinkNameHint')"
            :maxlength="32"
            autocomplete="off"
            variant="underline"
            v-model="title"
          )
  .sidebar-left-section-caption.sidebar-left-section-content {{ t('LinkNameHelp') }}
  .sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content
        .row.row-with-padding
          .row-title-row.row-row
            .row-title {{ t('EditInvitation.ExpiryDate') }}
          StandardDateTimeInput(
            type="datetime-local"
            input-test-id="edit-chat-invite-link-expiry"
            input-class="edit-chat-invite-link-expiry"
            :aria-label="t('EditInvitation.ExpiryDate')"
            v-model="expiration"
          )
        .row.row-with-padding
          .row-title-row.row-row
            .row-title {{ t('EditInvitation.NumberOfUsers') }}
          DsTextField.edit-chat-invite-link-limit(
            input-id="edit-chat-invite-link-limit"
            input-test-id="edit-chat-invite-link-limit"
            type="number"
            :min="0"
            :max="9999"
            :aria-label="t('EditInvitation.NumberOfUsers')"
            v-model="usageLimit"
          )
  .sidebar-left-section-caption.sidebar-left-section-content {{ t('UsesLimitHelp') }}
  .sidebar-left-section-container(v-if="isBroadcast")
    .sidebar-left-section
      .sidebar-left-section-content
        label.row.row-with-padding.row-with-toggle
          .row-title-row.row-row
            .row-title {{ t('ApproveNewMembers') }}
            label.checkbox-field.checkbox-field-toggle
              input.checkbox-field-input(type="checkbox" data-testid="edit-chat-invite-link-request-needed" v-model="requestNeeded")
              .checkbox-toggle
                .checkbox-toggle-circle
        label.row.row-with-padding.row-with-toggle(v-if="!payload.invite")
          .row-title-row.row-row
            .row-title {{ t('InviteLink.Subscription.Title') }}
            label.checkbox-field.checkbox-field-toggle
              input.checkbox-field-input(type="checkbox" data-testid="edit-chat-invite-link-paid" v-model="paid")
              .checkbox-toggle
                .checkbox-toggle-circle
        .input-wrapper(v-if="paid && !payload.invite")
          DsTextField(
            input-id="edit-chat-invite-link-stars"
            input-test-id="edit-chat-invite-link-stars"
            type="number"
            :min="1"
            :max="config?.starsSubscriptionAmountMax"
            :label="t('InviteLink.Subscription.Placeholder')"
            variant="underline"
            v-model="stars"
          )
  DsFab.edit-chat-invite-link-save(
    icon="check"
    :aria-label="t('Save')"
    :visible="isDirty && !isLoading"
    :class="{hide: !isDirty || isLoading}"
    :disabled="isSaving || isLoading || !title.trim()"
    :busy="isSaving"
    test-id="edit-chat-invite-link-save"
    @click="save"
  )
</template>
