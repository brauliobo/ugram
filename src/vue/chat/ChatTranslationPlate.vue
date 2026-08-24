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
import { getIconContent } from '@components/icon';
const props = defineProps({
    model: { type: Object, required: true },
    hidden: { type: Object, required: true },
    onVisibleChange: { type: Function, required: true }
});
const root = ref();
const state = ref(props.model.getState());
const menuOpen = ref(false);
let unsubscribe;
const isHidden = computed(() => props.hidden.value);
const translateIcon = getIconContent('premium_translate');
const menuIcon = getIconContent('more');
const languageIcon = getIconContent('premium_translate');
const doNotTranslateIcon = getIconContent('hand');
const hideIcon = getIconContent('crossround');
function applyState(nextState) {
    state.value = nextState;
    props.onVisibleChange(nextState.visible);
}
function closeMenu() {
    menuOpen.value = false;
}
function toggleMenu() {
    menuOpen.value = !menuOpen.value;
}
function toggleTranslation() {
    void props.model.toggleTranslation();
}
function selectLanguage() {
    return __awaiter(this, void 0, void 0, function* () {
        closeMenu();
        try {
            yield props.model.selectLanguage();
        }
        catch (_a) {
            // Closing the existing picker is a normal cancellation.
        }
    });
}
function addDoNotTranslate() {
    closeMenu();
    void props.model.addDoNotTranslate();
}
function hide() {
    closeMenu();
    void props.model.hide();
}
function onDocumentPointerDown(event) {
    var _a;
    if (!((_a = root.value) === null || _a === void 0 ? void 0 : _a.contains(event.target))) {
        closeMenu();
    }
}
function onDocumentKeydown(event) {
    if (event.key === 'Escape') {
        closeMenu();
    }
}
onMounted(() => {
    unsubscribe = props.model.subscribe(applyState);
    applyState(props.model.getState());
    document.addEventListener('pointerdown', onDocumentPointerDown, true);
    document.addEventListener('keydown', onDocumentKeydown);
});
onBeforeUnmount(() => {
    unsubscribe === null || unsubscribe === void 0 ? void 0 : unsubscribe();
    document.removeEventListener('pointerdown', onDocumentPointerDown, true);
    document.removeEventListener('keydown', onDocumentKeydown);
});</script>

<template lang="pug">
div.pinned-container.pinned-translation(
  ref="root"
  data-testid="chat-translation-plate"
  :class="{hide: isHidden}"
)
  button.btn-primary.primary.btn-transparent.pinned-container-primary-button.pinned-translation-primary-button(
    type="button"
    data-testid="chat-translation-primary"
    :aria-pressed="state.enabled"
    @click="toggleTranslation"
  )
    span.tgico.pinned-translation-primary-button-icon(aria-hidden="true") {{ translateIcon }}
    | {{ state.primaryLabel }}
  button.btn-icon.more.btn-menu-toggle(
    type="button"
    data-testid="chat-translation-menu-button"
    aria-label="Translation options"
    :aria-expanded="menuOpen"
    @click.stop="toggleMenu"
  )
    span.tgico(aria-hidden="true") {{ menuIcon }}
  .btn-menu.bottom-left.pinned-translation-menu(
    v-if="menuOpen"
    data-testid="chat-translation-menu"
    :class="{active: menuOpen}"
  )
    button.btn-menu-item.rp-overflow(
      v-if="state.premium"
      type="button"
      data-testid="chat-translation-language"
      @click.stop="selectLanguage"
    )
      span.btn-menu-item-icon.tgico(aria-hidden="true") {{ languageIcon }}
      span.btn-menu-item-text {{ state.translateMenuLabel }}
    button.btn-menu-item.rp-overflow(
      v-if="state.premium"
      type="button"
      data-testid="chat-translation-do-not-translate"
      @click.stop="addDoNotTranslate"
    )
      span.btn-menu-item-icon.tgico(aria-hidden="true") {{ doNotTranslateIcon }}
      span.btn-menu-item-text {{ state.doNotTranslateLabel }}
    hr(v-if="state.premium")
    button.btn-menu-item.rp-overflow(
      type="button"
      data-testid="chat-translation-hide"
      @click.stop="hide"
    )
      span.btn-menu-item-icon.tgico(aria-hidden="true") {{ hideIcon }}
      span.btn-menu-item-text {{ state.hideLabel }}
</template>
