<script setup>import { onBeforeUnmount, onMounted } from 'vue';
import AppSelectPeers from '@components/appSelectPeers';
import { setButtonLoader } from '@components/putPreloader';
import ButtonCorner from '@components/buttonCorner';
import Button from '@components/button';
import SettingSection from '@components/settingSection';
import { i18n } from '@lib/langPack';
import { collectAddMembersSelection, getAddMembersInitialSelection } from '@components/vueTabs/addMembersModel';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: true },
    selectorFactory: { type: Function, required: false }
});
let selector;
let nextButton;
let categoriesSection;
function attachToPromise(promise) {
    const removeLoader = setButtonLoader(nextButton, 'arrow_next');
    promise.then((result) => {
        if (result === false) {
            removeLoader();
            return;
        }
        props.tab.close();
    }, () => {
        removeLoader();
    });
}
function onNext() {
    var _a, _b;
    const { peerIds, extras } = collectAddMembersSelection(selector.getSelected());
    const result = (_b = (_a = props.payload).takeOut) === null || _b === void 0 ? void 0 : _b.call(_a, peerIds, extras);
    if (props.payload.skippable && !(result instanceof Promise)) {
        props.tab.close();
    }
    else if (result instanceof Promise) {
        attachToPromise(result);
    }
    else if (result === undefined) {
        props.tab.close();
    }
}
function createCategories() {
    const categories = props.payload.extraCategories;
    if (!(categories === null || categories === void 0 ? void 0 : categories.length))
        return;
    const categoriesByKey = new Map(categories.map((category) => [category.key, category]));
    categoriesSection = new SettingSection({
        noDelimiter: true,
        name: props.payload.extraCategoriesSectionLangKey
    });
    categoriesSection.container.classList.add('folder-categories');
    const fragment = document.createDocumentFragment();
    categories.forEach((category) => {
        const button = Button('btn-primary btn-transparent folder-category-button', {
            icon: category.icon,
            text: category.text
        });
        button.dataset.peerId = category.key;
        button.append(selector.checkbox());
        fragment.append(button);
    });
    categoriesSection.content.append(fragment);
    const add = selector.add.bind(selector);
    selector.add = (options) => {
        const category = typeof options.key === 'string' ? categoriesByKey.get(options.key) : undefined;
        return add(Object.assign(Object.assign({}, options), { title: category ? i18n(category.text) : options.title, fallbackIcon: category ? category.icon : options.fallbackIcon }));
    };
    selector.scrollable.append(categoriesSection.container, selector.scrollable.container.lastElementChild);
}
function createSelector() {
    var _a, _b;
    const isPrivacy = props.payload.type === 'privacy';
    const selectorFactory = props.selectorFactory || ((options) => new AppSelectPeers(options));
    selector = selectorFactory({
        appendTo: props.tab.content,
        middleware: props.tab.middleware,
        onChange: props.payload.skippable ? undefined : (length) => {
            nextButton.classList.toggle('is-visible', !!length);
        },
        peerType: props.payload.peerType || [props.payload.peerLoader ?
                'custom' :
                (props.payload.channelParticipantsPeerId ?
                    'channelParticipants' :
                    (isPrivacy ? 'dialogs' : 'contacts'))],
        peerId: props.payload.channelParticipantsPeerId,
        getMoreCustom: props.payload.peerLoader,
        placeholder: props.payload.placeholder,
        exceptSelf: (_a = props.payload.exceptSelf) !== null && _a !== void 0 ? _a : (isPrivacy || !!props.payload.channelParticipantsPeerId || !!props.payload.peerLoader),
        filterPeerTypeBy: (_b = props.payload.filterPeerTypeBy) !== null && _b !== void 0 ? _b : (isPrivacy ? ['isAnyGroup', 'isUser'] : undefined),
        managers: props.tab.managers,
        design: isPrivacy ? 'round' : 'square',
        checkboxSide: isPrivacy ? 'right' : 'left'
    });
    if (props.payload.limit) {
        const add = selector.add.bind(selector);
        selector.add = (options) => {
            var _a, _b;
            const selectedPeersCount = [...selector.selected].filter((key) => typeof key !== 'string').length;
            if (typeof options.key !== 'string' &&
                !selector.selected.has(options.key) &&
                selectedPeersCount >= props.payload.limit) {
                (_b = (_a = props.payload).limitCallback) === null || _b === void 0 ? void 0 : _b.call(_a);
                return false;
            }
            return add(options);
        };
    }
    createCategories();
    const initialSelection = getAddMembersInitialSelection(props.payload);
    if (initialSelection.length)
        selector.addInitial(initialSelection);
}
onMounted(() => {
    var _a;
    props.tab.container.classList.add('add-members-container');
    nextButton = ButtonCorner({ icon: 'arrow_next' });
    nextButton.dataset.testid = 'add-members-next';
    nextButton.addEventListener('click', onNext);
    props.tab.content.append(nextButton);
    (_a = props.tab.scrollable.container) === null || _a === void 0 ? void 0 : _a.remove();
    props.payload.attachToPromise = attachToPromise;
    createSelector();
    nextButton.disabled = false;
    nextButton.classList.toggle('is-visible', props.payload.skippable);
});
onBeforeUnmount(() => {
    selector === null || selector === void 0 ? void 0 : selector.destroy();
    categoriesSection === null || categoriesSection === void 0 ? void 0 : categoriesSection.container.remove();
    nextButton === null || nextButton === void 0 ? void 0 : nextButton.removeEventListener('click', onNext);
    nextButton === null || nextButton === void 0 ? void 0 : nextButton.remove();
    props.tab.container.classList.remove('add-members-container');
});</script>

<template lang="pug">
div.add-members-tab(data-testid="add-members-tab")
</template>
