<script setup>var _a, _b, _c, _d, _e, _f;
import {computed, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import ButtonIcon from '@components/buttonIcon';
import {handleChannelsTooMuch} from '@components/popups/channelsTooMuch';
import confirmationPopup from '@components/confirmationPopup';
import showDatePickerPopup from '@components/popups/datePicker';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import appImManager from '@lib/appImManager';
import {formatDate, formatFullSentTime} from '@helpers/date';
import formatDuration from '@helpers/formatDuration';
import {getPeerDisplayName} from '@helpers/peerDisplayName';
import {wrapFormattedDuration} from '@components/wrappers/wrapDuration';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {passwordPopup} from '@components/popups/password';
import {createUserPermissionsController} from '@components/vueTabs/userPermissionsModel';
import Row from '@/vue/common/layout/Row.vue';
import Select from '@/vue/common/inputs/Select.vue';
import backend from '@backend';
import {ChatRight} from '@backend/model';
import {BANNED_RIGHTS_UNTIL_FOREVER} from '@backend/constants';
const props = defineProps({
    tab: {type: Object, required: true},
    payload: {type: Object, required: true},
    actions: {type: Object, required: false},
    myId: {type: Number, required: false},
    onError: {type: Function, required: false}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = shallowRef({
    kind: 'communityId' in props.payload ? 'community' : 'chat',
    isAdminMode: false,
    isLoading: true,
    isReady: false,
    fields: [],
    canEdit: false,
    canDismiss: false,
    canClearException: false,
    isAdmin: false,
    isCreator: false,
    rank: '',
    rankEnabled: false,
    rankLabel: 'ChatAdmin',
    memberRank: '',
    memberRankEnabled: false,
    memberRankLabel: 'ChatMemberRank',
    canTransferOwnership: false,
    duration: BANNED_RIGHTS_UNTIL_FOREVER,
    showAddAsAdmin: false,
    addAsAdmin: true,
    showGuardBot: false,
    guardBotEnabled: false,
    hasChanges: false,
    isSaving: false
});
let saveButton;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
const userName = computed(() => {
    const user = snapshot.value.user;
    return user ? getPeerDisplayName(user, {fallback: String(user.id)}) : '';
});
const isBroadcast = computed(() => {
    const chat = snapshot.value.chat;
    return backend.model.peer.isChannel(chat) && !backend.model.peer.isForbidden(chat) && backend.model.peer.isBroadcast(chat);
});
const adminCaptionKey = computed(() => {
    if(!snapshot.value.canEdit)
        return 'EditAdminCantEdit';
    const addAdmins = snapshot.value.fields.find((field) => field.key === ChatRight.ADD_ADMINS);
    return (addAdmins === null || addAdmins === void 0 ? void 0 : addAdmins.checked) ? 'Channel.Admin.AdminAccess' : 'Channel.Admin.AdminRestricted';
});
const durationOptions = computed(() => [{
        value: BANNED_RIGHTS_UNTIL_FOREVER,
        label: t('UserPermissions.Duration.Forever')
    }, {
        value: 86400,
        label: wrapFormattedDuration(formatDuration(86400, 1), true)
    }, {
        value: 86400 * 7,
        label: wrapFormattedDuration(formatDuration(86400 * 7, 1), true)
    }, {
        value: 86400 * 365 / 12,
        label: wrapFormattedDuration(formatDuration(86400 * 365 / 12, 1), true)
    }]);
const durationLabel = computed(() => {
    const duration = snapshot.value.duration;
    if(duration === BANNED_RIGHTS_UNTIL_FOREVER)
        return t('UserPermissions.Duration.Forever');
    const standard = durationOptions.value.find((option) => option.value === duration);
    return (standard === null || standard === void 0 ? void 0 : standard.label) || formatDate(new Date(duration * 1000), {withTime: true}).textContent || '';
});
const durationSelectValue = computed(() => {
    const duration = snapshot.value.duration;
    return durationOptions.value.some((option) => option.value === duration) ? duration : 0;
});
const durationSelectOptions = computed(() => [
    ...durationOptions.value,
    {value: 0, label: durationLabel.value}
]);
const restrictedAtLabel = computed(() => {
    const restrictedBy = snapshot.value.restrictedBy;
    if(!restrictedBy)
        return '';
    return formatFullSentTime(restrictedBy.date).textContent || '';
});
const alwaysShowSave = !!('addingBot' in props.payload &&
    ((_a = props.payload.addingBot) === null || _a === void 0 ? void 0 : _a.existingAdmin) &&
    props.payload.addingBot.sendStartAfterAdmin &&
    props.payload.addingBot.startParam);
function getUserPeerId() {
    return 'communityId' in props.payload ?
        props.payload.participantId :
        props.payload.userId.toPeerId(false);
}
async function confirm(kind) {
    var _a;
    const peerId = getUserPeerId();
    const chat = snapshot.value.chat;
    if(kind === 'community-promote') {
        await confirmationPopup({
            titleLangKey: 'Community.PromoteAdmin',
            descriptionLangKey: 'Community.PromoteAdminConfirm',
            descriptionLangArgs: [await wrapPeerTitle({peerId})],
            button: {langKey: 'Community.Promote'}
        });
    }
    else if(kind === 'community-dismiss') {
        await confirmationPopup({
            titleLangKey: 'Community.RemoveAdmin',
            descriptionLangKey: 'Community.RemoveAdminConfirm',
            button: {langKey: 'Channel.Admin.Dismiss', isDanger: true}
        });
    }
    else if(kind === 'add-bot') {
        const chatPayload = props.payload;
        await confirmationPopup({
            titleLangKey: 'AddBot',
            descriptionLangKey: isBroadcast.value ? 'BotAddAsAdminChannelConfirm' : 'BotAddAsAdminGroupConfirm',
            descriptionLangArgs: [await wrapPeerTitle({peerId: chatPayload.chatId.toPeerId(true)})],
            button: {langKey: 'Add'}
        });
    }
    else if(kind === 'guard-replace') {
        const currentGuardBotId = snapshot.value.guardBotId;
        await confirmationPopup({
            titleLangKey: 'GuardBotReplaceTitle',
            descriptionLangKey: 'GuardBotReplaceText',
            descriptionLangArgs: [
                await wrapPeerTitle({peerId: currentGuardBotId.toPeerId(false)}),
                await wrapPeerTitle({peerId})
            ],
            button: {
                langKey: 'GuardBotReplaceUse',
                langArgs: [await wrapPeerTitle({peerId})]
            },
            peerId,
            rejectWithReason: true
        });
    }
    else if(kind === 'guard-enable') {
        await confirmationPopup({
            titleLangKey: isBroadcast.value ? 'ChannelSettingsJoinRequestChannel' : 'ChannelSettingsJoinRequest',
            descriptionLangKey: isBroadcast.value ? 'GuardBotEnableSubscribersText' : 'GuardBotEnableMembersText',
            descriptionLangArgs: [await wrapPeerTitle({peerId})],
            button: {langKey: 'GuardBotEnable'},
            peerId,
            rejectWithReason: true
        });
    }
    else if(kind === 'transfer-owner') {
        await confirmationPopup({
            button: {langKey: 'ChatOwnershipTransfer'},
            descriptionLangArgs: [
                await wrapPeerTitle({peerId: snapshot.value.chat.id.toPeerId(true)}),
                await wrapPeerTitle({peerId})
            ],
            descriptionLangKey: 'ChatOwnershipDescription',
            titleLangKey: 'ChatOwnershipTitle'
        });
    }
    else {
        await confirmationPopup({
            peerId: (_a = snapshot.value.chat) === null || _a === void 0 ? void 0 : _a.id.toPeerId(true),
            descriptionLangKey: 'Permissions.RemoveFromGroup',
            descriptionLangArgs: [await wrapPeerTitle({peerId})],
            titleLangKey: 'ChannelBlockUser',
            button: {langKey: 'Remove', isDanger: true}
        });
    }
}
async function transferOwnership({chatId, userId}) {
    const peerTitle = await wrapPeerTitle({peerId: chatId.toPeerId(true)});
    return passwordPopup({
        button: {langKey: 'Confirm'},
        descriptionLangArgs: [peerTitle],
        descriptionLangKey: 'ChatOwnershipPasswordDescription',
        titleLangKey: 'ChatOwnershipPasswordTitle',
        callback: (password) => backend.chats.transferOwnership({
            peerId: chatId.toPeerId(true), newOwnerPeerId: userId.toPeerId(false), password
        })
    });
}
const actions = Object.assign(Object.assign({}, props.actions), {confirm: ((_b = props.actions) === null || _b === void 0 ? void 0 : _b.confirm) || confirm, limit: ((_c = props.actions) === null || _c === void 0 ? void 0 : _c.limit) || ((callback) => handleChannelsTooMuch(callback)), onPeerOpen: ((_d = props.actions) === null || _d === void 0 ? void 0 : _d.onPeerOpen) || ((peerId) => appImManager.setInnerPeer({peerId})), setInnerPeer: ((_e = props.actions) === null || _e === void 0 ? void 0 : _e.setInnerPeer) || ((peerId) => appImManager.setInnerPeer({peerId})), onError: ((_f = props.actions) === null || _f === void 0 ? void 0 : _f.onError) || ((error) => {
        if(props.onError)
            props.onError(error);
        else
            console.error('user permissions error', error);
    }), transferOwnership});
const controller = createUserPermissionsController({
    tab: props.tab,
    payload: props.payload,
    actions,
    myId: props.myId
});
function updateSaveButton() {
    if(!saveButton)
        return;
    const active = snapshot.value.hasChanges || alwaysShowSave;
    saveButton.classList.toggle('appear-zoom--active', active);
    saveButton.disabled = !snapshot.value.isReady || snapshot.value.isSaving || !snapshot.value.canEdit;
}
async function save() {
    try {
        await controller.save();
    }
    catch(_a) { }
}
function onFieldCheckboxClick() {}
function onFieldChange(field, event) {
    controller.setField(field.key, event.target.checked);
}
function onFieldRowClick(field) {
    if(field.isParent && !field.disabled) {
        controller.setField(field.key, !field.checked);
    }
}
function onDurationSelect(value) {
    const duration = Number(value);
    if(duration) {
        controller.setDuration(duration);
    }
    else {
        setCustomDuration();
    }
}
function setCustomDuration() {
    showDatePickerPopup({
        initDate: new Date(),
        withTime: true,
        onPick: (timestamp) => controller.setDuration(timestamp),
        btnConfirmLangKey: 'Set'
    });
}
function openRestrictedBy() {
    var _a, _b;
    const peerId = (_a = snapshot.value.restrictedBy) === null || _a === void 0 ? void 0 : _a.peerId;
    if(peerId)
        (_b = actions.onPeerOpen) === null || _b === void 0 ? void 0 : _b.call(actions, peerId);
}
function onRankInput(event) {
    controller.setRank(event.target.value);
}
function onMemberRankInput(event) {
    controller.setMemberRank(event.target.value);
}
function onAddAsAdminChange(event) {
    controller.setAddAsAdmin(event.target.checked);
}
function onGuardBotChange(event) {
    controller.setGuardBotEnabled(event.target.checked);
}
async function runAction(action) {
    try {
        await action();
    }
    catch(_a) { }
}
async function confirmOnClose() {
    if(!snapshot.value.hasChanges || snapshot.value.isSaving)
        return;
    try {
        await confirmationPopup({
            button: {langKey: 'Save'},
            buttons: [
                {langKey: 'Save'},
                {isCancel: true, langKey: 'Discard'}
            ],
            titleLangKey: 'UnsavedChanges',
            descriptionLangKey: 'UnsavedChangesDescription',
            rejectWithReason: true
        });
        await controller.save();
    }
    catch(reason) {
        if(reason !== 'canceled')
            throw reason;
    }
}
watch([
    () => snapshot.value.hasChanges,
    () => snapshot.value.isReady,
    () => snapshot.value.isSaving,
    () => snapshot.value.canEdit,
    languageVersion
], updateSaveButton, {immediate: true});
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
onMounted(() => {
    props.tab.container.classList.add('edit-peer-container', 'user-permissions-container');
    saveButton = ButtonIcon('check primary appear-zoom', {noRipple: true});
    saveButton.dataset.testid = 'user-permissions-save';
    saveButton.setAttribute('aria-label', t('Save'));
    saveButton.addEventListener('click', () => void save());
    props.tab.header.append(saveButton);
    props.tab.setConfirmationGuard(confirmOnClose);
    const unsubscribe = controller.subscribe((nextSnapshot) => {
        snapshot.value = nextSnapshot;
    });
    lifecycle.onDispose(unsubscribe);
    void controller.start();
});
onBeforeUnmount(() => {
    controller.dispose();
    saveButton === null || saveButton === void 0 ? void 0 : saveButton.remove();
    props.tab.container.classList.remove('edit-peer-container', 'user-permissions-container');
    lifecycle.dispose();
});
</script>

<template lang="pug">
div.user-permissions-tab(
  data-testid="user-permissions-tab"
  :data-kind="snapshot.kind"
  :data-ready="snapshot.isReady ? 'true' : 'false'"
)
  .user-permissions-peer-card.chatlist-container(v-if="snapshot.isReady && snapshot.user" data-testid="user-permissions-peer")
    Row(
      single-line
      :title="userName"
      :subtitle="snapshot.user.username ? '@' + snapshot.user.username : ''"
    )

  .user-permissions-actions.sidebar-left-section-container(v-if="snapshot.isReady && snapshot.canTransferOwnership")
    .sidebar-left-section.no-delimiter
      .sidebar-left-section-content
        button.btn-primary.btn-transparent.user-permissions-action(
          type="button"
          data-testid="user-permissions-transfer-ownership"
          @click="runAction(controller.transferOwnership)"
        ) {{ t('ChatOwnershipTransfer') }}

  .user-permissions-section.sidebar-left-section-container(v-if="snapshot.isReady && snapshot.isAdminMode")
    .sidebar-left-section
      hr
      .sidebar-left-section-content
        .sidebar-left-h2.sidebar-left-section-name {{ t('EditAdminWhatCanDo') }}
        .user-permissions-fields
          .row.row-with-padding.row-with-toggle.user-permission-row(
            v-for="field in snapshot.fields"
            :key="field.key"
            :class="{'user-permission-child-row': !!field.parentKey, 'user-permission-parent-row': !!field.isParent}"
            :data-testid="'user-permissions-field-' + field.key"
            :title="field.restrictionText ? t(field.restrictionText) : undefined"
            @click="onFieldRowClick(field)"
          )
            .row-title-row.row-row
              .row-title {{ t(field.text) }}
              label.checkbox-field.checkbox-field-toggle(
                :class="{'checkbox-field-toggle-restriction': !!field.restrictionText}"
              )
                input.checkbox-field-input(
                  type="checkbox"
                  :checked="field.checked"
                  :disabled="field.disabled || !!field.isParent"
                  @click.stop="onFieldCheckboxClick"
                  @change="onFieldChange(field, $event)"
                )
                .checkbox-toggle
                  .checkbox-toggle-circle
        .input-wrapper.user-permissions-rank(v-if="snapshot.rankEnabled" data-testid="user-permissions-rank")
          .input-field
            input.input-field-input(
              type="text"
              maxlength="16"
              :value="snapshot.rank"
              :disabled="!snapshot.rankEnabled"
              data-testid="user-permissions-rank-input"
              @input="onRankInput"
            )
            .input-field-border
            label {{ t(snapshot.rankLabel) }}
    .sidebar-left-section-caption.sidebar-left-section-content(data-testid="user-permissions-admin-caption") {{ t(adminCaptionKey) }}

  .user-permissions-add-as-admin.sidebar-left-section-container(v-if="snapshot.isReady && snapshot.showAddAsAdmin")
    .sidebar-left-section.no-delimiter
      .sidebar-left-section-content
        .row.row-with-padding.row-with-toggle(data-testid="user-permissions-add-as-admin")
          .row-title-row.row-row
            .row-title {{ t('EditAdmin') }}
            label.checkbox-field.checkbox-field-toggle
              input.checkbox-field-input(type="checkbox" :checked="snapshot.addAsAdmin" @change="onAddAsAdminChange")
              .checkbox-toggle
                .checkbox-toggle-circle

  .user-permissions-guard-bot.sidebar-left-section-container(v-if="snapshot.isReady && snapshot.showGuardBot")
    .sidebar-left-section
      hr
      .sidebar-left-section-content
        .row.row-with-padding.row-with-toggle(data-testid="user-permissions-guard-bot")
          .row-title-row.row-row
            .row-title {{ t('GuardBotProcessJoinRequests') }}
            label.checkbox-field.checkbox-field-toggle
              input.checkbox-field-input(type="checkbox" :checked="snapshot.guardBotEnabled" @change="onGuardBotChange")
              .checkbox-toggle
                .checkbox-toggle-circle
      .sidebar-left-section-caption.sidebar-left-section-content {{ t('GuardBotProcessJoinRequestsInfo') }}

  .user-permissions-section.sidebar-left-section-container(v-if="snapshot.isReady && !snapshot.isAdminMode")
    .sidebar-left-section
      hr
      .sidebar-left-section-content
        .sidebar-left-h2.sidebar-left-section-name {{ t('UserRestrictionsCanDo') }}
        .user-permissions-fields
          .row.row-with-padding.row-with-toggle.user-permission-row(
            v-for="field in snapshot.fields"
            :key="field.key"
            :class="{'user-permission-child-row': !!field.parentKey, 'user-permission-parent-row': !!field.isParent}"
            :data-testid="'user-permissions-field-' + field.key"
            :title="field.restrictionText ? t(field.restrictionText) : undefined"
            @click="onFieldRowClick(field)"
          )
            .row-title-row.row-row
              .row-title {{ t(field.text) }}
              label.checkbox-field.checkbox-field-toggle
                input.checkbox-field-input(
                  type="checkbox"
                  :checked="field.checked"
                  :disabled="field.disabled || !!field.isParent"
                  @click.stop="onFieldCheckboxClick"
                  @change="onFieldChange(field, $event)"
                )
                .checkbox-toggle
                  .checkbox-toggle-circle
      .sidebar-left-section-content(v-if="snapshot.memberRankEnabled")
        .input-wrapper.user-permissions-rank(data-testid="user-permissions-member-rank")
          .input-field
            input.input-field-input(
              type="text"
              maxlength="16"
              :value="snapshot.memberRank"
              :disabled="!snapshot.memberRankEnabled"
              data-testid="user-permissions-member-rank-input"
              @input="onMemberRankInput"
            )
            .input-field-border
            label {{ t(snapshot.memberRankLabel) }}
      .sidebar-left-section-content.user-permissions-duration
        Row(
          single-line
          :title="t('UserPermissions.Duration')"
          test-id="user-permissions-duration"
        )
          template(#trailing="")
            Select(
              :model-value="durationSelectValue"
              :options="durationSelectOptions"
              :aria-label="t('UserPermissions.Duration')"
              variant="inline"
              compact
              @select="onDurationSelect"
            )

  .user-permissions-restricted-by.sidebar-left-section-caption.sidebar-left-section-content(v-if="snapshot.isReady && snapshot.restrictedBy" data-testid="user-permissions-restricted-by")
    | {{ t('UserPermissions.RestrictedBy') }}
    button.user-permissions-peer-link(type="button" @click="openRestrictedBy") {{ t('UserPermissions.RestrictedBy') }}
    |  {{ restrictedAtLabel }}

  .user-permissions-actions.sidebar-left-section-container(v-if="snapshot.isReady && !snapshot.isAdminMode")
    .sidebar-left-section.no-delimiter
      .sidebar-left-section-content
        button.btn-primary.btn-transparent.danger.user-permissions-action(
          v-if="snapshot.canClearException"
          type="button"
          data-testid="user-permissions-clear-exception"
          @click="runAction(controller.clearException)"
        ) {{ t('GroupPermission.Delete') }}
        button.btn-primary.btn-transparent.danger.user-permissions-action(
          type="button"
          data-testid="user-permissions-remove"
          @click="runAction(controller.removeFromChat)"
        ) {{ t('UserRestrictionsBlock') }}

  .user-permissions-actions.sidebar-left-section-container(v-if="snapshot.isReady && snapshot.isAdminMode && snapshot.canDismiss")
    .sidebar-left-section.no-delimiter
      .sidebar-left-section-content
        button.btn-primary.btn-transparent.danger.user-permissions-action(
          type="button"
          data-testid="user-permissions-dismiss"
          @click="runAction(controller.dismiss)"
        ) {{ t('Channel.Admin.Dismiss') }}

  .sidebar-left-section-caption.sidebar-left-section-content(v-if="snapshot.isReady && snapshot.isAdminMode") {{ t('EditAdminWhatCanDo') }}
</template>
