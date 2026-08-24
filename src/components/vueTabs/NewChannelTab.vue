<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var _a;
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import ButtonCorner from '@components/buttonCorner';
import { createAdapterLifecycle, createI18nAdapter, createManagerAccess } from '@/vue/adapters';
import { createNewChannelController, validateNewChannelFields } from '@components/vueTabs/newChannelModel';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: true },
    managers: { type: Object, required: false },
    navigation: { type: Object, required: false },
    handleChannelsTooMuch: { type: Function, required: false },
    avatarEditor: { type: Object, required: false }
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managerAccess = createManagerAccess();
const managers = props.managers || managerAccess.get('appChatsManager');
const title = ref('');
const about = ref('');
const languageVersion = ref(0);
const avatarHost = ref();
const isSubmitting = ref(false);
let nextButton;
let uploadAvatar;
let avatarEditor = props.avatarEditor;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
const validation = computed(() => validateNewChannelFields(title.value, about.value));
const titleError = computed(() => !!title.value && !validation.value.titleValid);
const aboutError = computed(() => !!about.value && !validation.value.aboutValid);
function updateNextButton() {
    if (!nextButton)
        return;
    nextButton.classList.toggle('is-visible', validation.value.canSubmit);
    nextButton.classList.toggle('hide', !validation.value.canSubmit);
    nextButton.disabled = !validation.value.canSubmit || isSubmitting.value;
}
function getLimitHandler() {
    if (props.handleChannelsTooMuch)
        return props.handleChannelsTooMuch;
    return (getPromise) => import('@components/popups/channelsTooMuch')
        .then(({ handleChannelsTooMuch }) => handleChannelsTooMuch(getPromise));
}
function openChannel(channelId) {
    return __awaiter(this, void 0, void 0, function* () {
        if (props.navigation) {
            props.navigation.appImManager.setInnerPeer({ peerId: channelId.toPeerId(true) });
            props.navigation.appSidebarLeft.removeTabFromHistory(props.tab);
            void props.navigation.addChatUsers({
                peerId: channelId.toPeerId(true),
                slider: props.tab.slider,
                skippable: true
            });
            return;
        }
        const [{ default: appImManager }, { default: appSidebarLeft }, { default: addChatUsers }] = yield Promise.all([
            import('@lib/appImManager'),
            import('@components/sidebarLeft'),
            import('@components/addChatUsers')
        ]);
        appImManager.setInnerPeer({ peerId: channelId.toPeerId(true) });
        appSidebarLeft.removeTabFromHistory(props.tab);
        void addChatUsers({
            peerId: channelId.toPeerId(true),
            slider: props.tab.slider,
            skippable: true
        });
    });
}
const controller = createNewChannelController({
    managers,
    handleChannelsTooMuch: getLimitHandler(),
    openAfter: (_a = props.payload.openAfter) !== null && _a !== void 0 ? _a : true,
    onCreate: props.payload.onCreate,
    close: () => props.tab.close(),
    openChannel,
    onError: (error) => console.error('createChannel error', error)
});
function submit() {
    return __awaiter(this, void 0, void 0, function* () {
        if (isSubmitting.value)
            return;
        isSubmitting.value = true;
        try {
            yield controller.submit({
                title: title.value,
                about: about.value,
                uploadAvatar: avatarEditor === null || avatarEditor === void 0 ? void 0 : avatarEditor.getUpload()
            });
        }
        finally {
            isSubmitting.value = false;
            updateNextButton();
        }
    });
}
watch([validation, isSubmitting, languageVersion], updateNextButton, { immediate: true });
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
onMounted(() => {
    var _a;
    props.tab.container.classList.add('new-channel-container');
    if (avatarEditor) {
        (_a = avatarHost.value) === null || _a === void 0 ? void 0 : _a.append(avatarEditor.container);
    }
    else {
        void import('@components/avatarEdit').then(({ default: AvatarEdit }) => {
            var _a;
            if (lifecycle.disposed)
                return;
            const editor = new AvatarEdit((payload) => {
                uploadAvatar = payload;
            });
            avatarEditor = {
                container: editor.container,
                clear: () => editor.clear(),
                getUpload: () => uploadAvatar
            };
            (_a = avatarHost.value) === null || _a === void 0 ? void 0 : _a.append(editor.container);
        });
    }
    nextButton = ButtonCorner({ icon: 'arrow_next' });
    nextButton.dataset.testid = 'new-channel-next';
    nextButton.addEventListener('click', () => void submit());
    props.tab.content.append(nextButton);
    updateNextButton();
});
onBeforeUnmount(() => {
    controller.dispose();
    avatarEditor === null || avatarEditor === void 0 ? void 0 : avatarEditor.clear();
    avatarEditor === null || avatarEditor === void 0 ? void 0 : avatarEditor.container.remove();
    nextButton === null || nextButton === void 0 ? void 0 : nextButton.remove();
    props.tab.container.classList.remove('new-channel-container');
    lifecycle.dispose();
});</script>

<template lang="pug">
div.new-channel-tab(data-testid="new-channel-tab" :aria-busy="isSubmitting")
  .sidebar-left-section-container
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          div.avatar-edit-host(ref="avatarHost" data-testid="new-channel-avatar")
          .input-wrapper
            .input-field
              input.input-field-input(
                id="new-channel-name"
                type="text"
                autocomplete="off"
                required
                maxlength="128"
                data-testid="new-channel-name"
                v-model="title"
                :class="{'is-empty': !title, error: titleError}"
                :aria-invalid="titleError"
              )
              .input-field-border
              label(for="new-channel-name") {{ t('EnterChannelName') }}
            .input-field
              textarea.input-field-input(
                id="new-channel-description"
                autocomplete="off"
                maxlength="255"
                rows="2"
                data-testid="new-channel-description"
                v-model="about"
                :class="{'is-empty': !about, error: aboutError}"
                :aria-invalid="aboutError"
              )
              .input-field-border
              label(for="new-channel-description") {{ t('DescriptionOptionalPlaceholder') }}
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('Channel.DescriptionHolderDescrpiton') }}
</template>
