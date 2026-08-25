<script setup>import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import AvatarEdit from '@components/avatarEdit';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import CommunityAvatarEditor from '@components/vueTabs/CommunityAvatarEditor.vue';
import CommunityPeerRow from '@components/vueTabs/CommunityPeerRow.vue';
import {createCommunityCreateController} from '@components/vueTabs/communityManagementModel';
const props = defineProps({
    tab: {type: Object, required: true},
    payload: {type: Object, required: true},
    managers: {type: Object, required: true},
    navigation: {type: Object, required: true},
    notify: {type: Function, required: false},
    peersAdapter: {type: Object, required: false},
    avatarEditorFactory: {type: Function, required: false}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const title = ref('');
const mode = ref('all');
const sourceVisibility = ref('visible');
const hasAvatarPreview = ref(false);
const isSubmitting = ref(false);
const modeRadioName = `community-mode-${Math.random().toString(36).slice(2)}`;
let uploadAvatar;
let controller;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function notify(key) {
    if(props.notify) {
        props.notify(key);
        return;
    }
    void import('@components/toast').then(({toastNew}) => toastNew({langPackKey: key}));
}
function openVisibility() {
    var _a, _b;
    const options = {
        peerId: props.payload.peerId,
        initialVisibility: sourceVisibility.value,
        onSave: (next) => {
            sourceVisibility.value = next;
        }
    };
    void ((_b = (_a = props.navigation).openCommunityChatSettings) === null || _b === void 0 ? void 0 : _b.call(_a, options));
}
async function submit() {
    if(!controller)
        return;
    const draft = {
        title: title.value,
        visibility: sourceVisibility.value,
        mode: mode.value,
        hasAvatarPreview: hasAvatarPreview.value
    };
    isSubmitting.value = true;
    try {
        await controller.submit(draft, uploadAvatar);
    }
    finally {
        isSubmitting.value = false;
    }
}
const createAvatarEditor = props.avatarEditorFactory || ((onChange) => new AvatarEdit(onChange));
const avatarEdit = createAvatarEditor((payload) => {
    uploadAvatar = payload;
    hasAvatarPreview.value = true;
});
const canSubmit = computed(() => !!title.value.trim() && !isSubmitting.value);
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
onMounted(() => {
    controller = createCommunityCreateController({
        peerId: props.payload.peerId,
        managers: Object.assign(Object.assign({}, props.managers.appCommunitiesManager), {appChatsManager: props.managers.appChatsManager}),
        isAlive: () => props.tab.middleware(),
        openEditCommunity: (communityId) => { var _a, _b; return (_b = (_a = props.navigation).openEditCommunity) === null || _b === void 0 ? void 0 : _b.call(_a, communityId); },
        createEditCommunityTab: props.navigation.createEditCommunityTab,
        sliceToEditChat: props.navigation.sliceToEditChat,
        notify,
        onError: (error) => console.error('create community error', error)
    });
});
onBeforeUnmount(() => {
    avatarEdit.clear();
    controller === null || controller === void 0 ? void 0 : controller.dispose();
    lifecycle.dispose();
});
</script>

<template lang="pug">
div.community-create-tab(data-testid="community-create-tab" :aria-busy="isSubmitting")
  .community-create-hero(data-testid="community-create-avatar")
    CommunityAvatarEditor(
      :editor="avatarEdit"
      :has-preview="hasAvatarPreview"
      :middleware="tab.middleware"
      :peer-id="payload.peerId"
      :title="title || t('Community.Title')"
      :upload-label="t('ChatAutomation.EditPhoto')"
    )
  section.sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content
        .input-wrapper
          label.input-field-label(for="community-name") {{ t('Community.Name') }}
          input#community-name.input-field-input(
            name="community-name"
            type="text"
            maxlength="128"
            required
            v-model="title"
            data-testid="community-create-name"
          )
  section.sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-name {{ t('Community.WhoCanAddChats') }}
      .sidebar-left-section-content(role="radiogroup" :aria-label="t('Community.WhoCanAddChats')")
        label.row.row-clickable.hover-effect.row-with-padding
          input(
            type="radio"
            :name="modeRadioName"
            value="all"
            v-model="mode"
            data-testid="community-create-mode-all"
          )
          .row-title-row.row-row
            .row-title {{ t('Community.AllMembers') }}
        .sidebar-left-section-caption.sidebar-left-section-content {{ t('Community.AllMembersInfo') }}
        label.row.row-clickable.hover-effect.row-with-padding
          input(
            type="radio"
            :name="modeRadioName"
            value="admins"
            v-model="mode"
            data-testid="community-create-mode-admins"
          )
          .row-title-row.row-row
            .row-title {{ t('Community.OnlyAdmins') }}
        .sidebar-left-section-caption.sidebar-left-section-content {{ t('Community.OnlyAdminsInfo') }}
  section.sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-name {{ t('Community.ChatsCount', [1]) }}
      .sidebar-left-section-content
        CommunityPeerRow(
          :peer-id="payload.peerId"
          :middleware="tab.middleware"
          :peers-adapter="peersAdapter"
          data-testid="community-create-source"
          @activate="openVisibility"
        )
  button.btn-primary(type="button" :disabled="!canSubmit" data-testid="community-create-submit" @click="submit")
    | {{ t('Community.Create') }}
</template>
