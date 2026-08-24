<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import PrivacyType from '@appManagers/utils/privacy/privacyType';
import PrivacySectionController from '@components/privacySectionModel';
import { copyTextToClipboard } from '@helpers/clipboard';
import { getIconContent } from '@components/icon';
import { toastNew } from '@components/toast';
import anchorCallback from '@helpers/dom/anchorCallback';
import rootScope from '@lib/rootScope';
import { createAdapterLifecycle, createI18nAdapter, createManagerAccess, subscribeToRootScopeEvent } from '@/vue/adapters';
import { getPrivacyLeafTabDefinition } from '@components/vueTabs/privacyTabsModel';
const props = defineProps({
    tab: { type: Object, required: true },
    tabId: { type: String, required: true },
    managers: { type: Object, required: false }
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managerAccess = createManagerAccess();
const usersManager = managerAccess.get('appUsersManager');
const sections = ref([]);
const languageVersion = ref(0);
const isReady = ref(false);
let appliedClass;
const exceptionKeys = ['disallow', 'allow'];
const exceptionIcons = {
    disallow: 'deleteuser',
    allow: 'adduser'
};
const premiumSource = {
    get: () => rootScope.getPremium(),
    subscribe: (listener) => subscribeToRootScopeEvent('premium_toggle', listener, lifecycle)
};
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
const isRTL = computed(() => {
    languageVersion.value;
    return i18nAdapter.getSnapshot().isRTL;
});
function t(key, args) {
    languageVersion.value;
    return i18nAdapter.t(key, args);
}
function createManagerBridge() {
    if (props.managers)
        return props.managers;
    const privacyManager = managerAccess.get('appPrivacyManager');
    const usersManager = managerAccess.get('appUsersManager');
    return {
        getPrivacy: (inputKey) => privacyManager.getPrivacy(inputKey),
        setPrivacy: (inputKey, rules) => privacyManager.setPrivacy(inputKey, rules),
        getUserInput: (userId) => usersManager.getUserInput(userId)
    };
}
function buildSections() {
    return __awaiter(this, void 0, void 0, function* () {
        let phoneNumber;
        if (props.tabId === 'phoneNumber') {
            const self = yield usersManager.getSelf();
            if (lifecycle.disposed)
                return;
            phoneNumber = '+' + self.phone;
        }
        const definition = getPrivacyLeafTabDefinition(props.tabId, phoneNumber);
        appliedClass = definition.className;
        props.tab.container.classList.add(definition.className);
        const managerBridge = createManagerBridge();
        let addedByPhoneController;
        const views = [];
        definition.sections.forEach((sectionDefinition, index) => {
            const onRadioChange = props.tabId === 'phoneNumber' && index === 0 ? (type) => {
                addedByPhoneController === null || addedByPhoneController === void 0 ? void 0 : addedByPhoneController.setType(PrivacyType.Everybody, true);
                const addedByPhone = views[1];
                if (addedByPhone) {
                    addedByPhone.hidden = type !== PrivacyType.Nobody;
                    sections.value = [...sections.value];
                }
            } : undefined;
            const controller = new PrivacySectionController(Object.assign(Object.assign({}, sectionDefinition), { onRadioChange, managers: managerBridge, premium: premiumSource }));
            if (props.tabId === 'phoneNumber' && index === 1) {
                addedByPhoneController = controller;
            }
            views.push({
                definition: sectionDefinition,
                controller,
                state: controller.getSnapshot(),
                hidden: false,
                unsubscribe: () => { }
            });
        });
        sections.value = views;
        views.forEach((view) => {
            view.unsubscribe = view.controller.subscribe((state) => {
                view.state = state;
                sections.value = [...sections.value];
            });
        });
        yield Promise.all(views.map(({ controller }) => controller.ready));
        if (lifecycle.disposed)
            return;
        if (props.tabId === 'phoneNumber') {
            const addedByPhone = views[1];
            if (addedByPhone) {
                addedByPhone.controller.setType(PrivacyType.Everybody, true);
                addedByPhone.hidden = views[0].state.type !== PrivacyType.Nobody;
                sections.value = [...sections.value];
            }
        }
        isReady.value = true;
    });
}
function selectOption(view, type) {
    if (view.state.locked && type !== PrivacyType.Everybody) {
        showPremiumError(view.definition.premiumError);
        return;
    }
    view.controller.setType(type);
}
function showPremiumError(langPackKey) {
    toastNew({
        langPackKey,
        langPackArguments: [anchorCallback(() => {
                void import('@components/popups/premium').then(({ default: PopupPremium }) => {
                    PopupPremium.show();
                });
            })]
    });
}
function openException(view, key) {
    return __awaiter(this, void 0, void 0, function* () {
        yield view.controller.ready;
        if (lifecycle.disposed)
            return;
        const exception = view.controller.getSnapshot().exceptions[key];
        if (!exception.visible)
            return;
        const selection = view.controller.getExceptionSelection(key);
        props.tab.openException({
            title: view.definition.exceptionTexts[key === 'allow' ? 1 : 0],
            selectedPeerIds: selection.peerIds,
            selectedExtras: selection.extras,
            onSelected: (peerIds, extras) => view.controller.setExceptionSelection(key, peerIds, extras)
        });
    });
}
function summaryText(view, key) {
    const parts = view.state.exceptions[key].summary;
    const delimiter = t('AutoDownloadSettings.Delimeter');
    return parts.map(({ key: langPackKey, args }) => t(langPackKey, args)).join(delimiter);
}
function isPremiumCaption(caption) {
    return !!caption && typeof caption !== 'string' && caption.kind === 'premium';
}
function isPhoneCaption(caption) {
    return !!caption && typeof caption !== 'string' && caption.kind === 'phone';
}
function richCaptionParts(caption) {
    return isPremiumCaption(caption) ? t(caption.key).split('\n\n') : [];
}
function plainCaption(caption) {
    if (!caption || typeof caption !== 'string')
        return '';
    return t(caption);
}
function phoneCaptionValue(caption) {
    return isPhoneCaption(caption) ? caption.phone : '';
}
function copyPhoneLink(phone) {
    const link = 'https://t.me/' + phone;
    void copyTextToClipboard(link);
    toastNew({ langPackKey: 'LinkCopied' });
}
onMounted(() => {
    props.tab.container.classList.add('privacy-tab');
    void buildSections();
});
onBeforeUnmount(() => {
    sections.value.forEach((view) => {
        view.unsubscribe();
        void view.controller.destroy();
    });
    props.tab.container.classList.remove('privacy-tab');
    if (appliedClass)
        props.tab.container.classList.remove(appliedClass);
    lifecycle.dispose();
});</script>

<template lang="pug">
div.privacy-tab-content(
  :data-testid="'privacy-tab-' + props.tabId"
  :dir="isRTL ? 'rtl' : 'ltr'"
  :aria-busy="!isReady"
  :data-ready="isReady ? 'true' : 'false'"
)
  template(v-for="view in sections" :key="view.definition.id")
    .sidebar-left-section-container.privacy-section(
      :class="{hide: view.hidden}"
      :data-testid="'privacy-section-' + view.definition.id"
    )
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            .sidebar-left-h2.sidebar-left-section-name {{ t(view.definition.title) }}
            form(:data-testid="'privacy-radio-group-' + view.definition.id")
              .row.no-subtitle.row-clickable.hover-effect(
                v-for="option in view.state.radioOptions"
                :key="option.type"
                :data-testid="'privacy-option-' + view.definition.id + '-' + option.type"
                @click.prevent="selectOption(view, option.type)"
              )
                .row-title
                  label.radio-field
                    input(
                      type="radio"
                      :name="'privacy-' + props.tabId + '-' + view.definition.id"
                      :value="option.type"
                      :checked="view.state.type === option.type"
                      :aria-label="t(option.label)"
                    )
                    .radio-field-main(:class="{'is-locked': view.state.locked && option.type !== PrivacyType.Everybody}")
                      span.radio-field-lock.tgico.tgico-premium_lock(v-if="view.state.locked && option.type !== PrivacyType.Everybody")
                      | {{ t(option.label) }}
          .sidebar-left-section-caption.sidebar-left-section-content(v-if="view.state.caption")
            template(v-if="isPremiumCaption(view.state.caption)")
              template(v-for="(part, index) in richCaptionParts(view.state.caption)" :key="index")
                br(v-if="index")
                a(v-if="index === richCaptionParts(view.state.caption).length - 1" href="#" @click.prevent="PopupPremium.show()") {{ part }}
                span(v-else="true") {{ part }}
            template(v-else-if="isPhoneCaption(view.state.caption)")
              | {{ t('PrivacyPhoneInfo') }}
              br
              br
              | {{ t('PrivacyPhoneInfo4') }}
              br
              a.anchor-copy(:href="'https://t.me/' + phoneCaptionValue(view.state.caption)" @click.prevent="copyPhoneLink(phoneCaptionValue(view.state.caption))") {{ 'https://t.me/' + phoneCaptionValue(view.state.caption) }}
            template(v-else="true") {{ plainCaption(view.state.caption) }}

    .sidebar-left-section-container.privacy-exceptions(
      :class="{hide: !view.state.showExceptions}"
      :data-testid="'privacy-exceptions-' + view.definition.id"
    )
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            .sidebar-left-h2.sidebar-left-section-name {{ t('PrivacyExceptions') }}
            .row.row-with-icon.row-clickable.hover-effect(
              v-for="key in exceptionKeys"
              v-show="view.state.exceptions[key].visible"
              :key="key"
              :data-testid="'privacy-exception-' + view.definition.id + '-' + key"
              @click="openException(view, key)"
            )
              .row-title {{ t(view.definition.exceptionTexts[key === 'allow' ? 1 : 0]) }}
              .row-subtitle {{ summaryText(view, key) }}
              span.row-icon.tgico(:class="'tgico-' + exceptionIcons[key]") {{ getIconContent(exceptionIcons[key]) }}
          .sidebar-left-section-caption.sidebar-left-section-content {{ t('PrivacySettingsController.PeerInfo') }}
</template>
