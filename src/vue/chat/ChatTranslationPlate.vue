<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref, type Ref} from 'vue';
import {getIconContent} from '@components/icon';
import type {TranslationModel, TranslationModelState} from '@components/chat/translationModel';

const props = defineProps<{
  model: TranslationModel,
  hidden: Ref<boolean>,
  onVisibleChange: (visible: boolean) => void
}>();

const root = ref<HTMLDivElement>();
const state = ref<TranslationModelState>(props.model.getState());
const menuOpen = ref(false);
let unsubscribe: (() => void) | undefined;

const isHidden = computed(() => props.hidden.value);
const translateIcon = getIconContent('premium_translate');
const menuIcon = getIconContent('more');
const languageIcon = getIconContent('premium_translate');
const doNotTranslateIcon = getIconContent('hand');
const hideIcon = getIconContent('crossround');

function applyState(nextState: TranslationModelState) {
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

async function selectLanguage() {
  closeMenu();
  try {
    await props.model.selectLanguage();
  } catch{
    // Closing the existing picker is a normal cancellation.
  }
}

function addDoNotTranslate() {
  closeMenu();
  void props.model.addDoNotTranslate();
}

function hide() {
  closeMenu();
  void props.model.hide();
}

function onDocumentPointerDown(event: PointerEvent) {
  if(!root.value?.contains(event.target as Node)) {
    closeMenu();
  }
}

function onDocumentKeydown(event: KeyboardEvent) {
  if(event.key === 'Escape') {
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
  unsubscribe?.();
  document.removeEventListener('pointerdown', onDocumentPointerDown, true);
  document.removeEventListener('keydown', onDocumentKeydown);
});
</script>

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
