<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {getIconContent} from '@components/icon';
import PickUserFolderTabs from '@components/popups/PickUserFolderTabs.vue';
import PickUserForwardFooter from '@components/popups/PickUserForwardFooter.vue';
import {
  isPickUserNavigationKey,
  movePickUserSelection
} from '@components/popups/pickUserModel';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const tabsMount = ref();
let observer;

const titleId = computed(() => `${props.controller.getSnapshot().testId}-title`);

function t(key, args) {
  languageVersion.value;
  return key ? i18n.t(key, args) : '';
}

function normalizeText(value) {
  if(value instanceof Node) return value.textContent;
  return value == null ? '' : String(value);
}

function footerText() {
  const button = props.popupProps.footerButtonProps || {};
  return normalizeText(button.children) || t(button.langKey, button.langArgs);
}

function visibleRows() {
  if(!tabsMount.value) return [];
  return [...tabsMount.value.querySelectorAll('.selector.active .row[data-peer-id]')]
    .filter((row) => row.offsetParent !== null);
}

function enhanceRows() {
  for(const row of visibleRows()) {
    if(!row.hasAttribute('role')) row.setAttribute('role', 'option');
    if(!row.hasAttribute('tabindex')) row.tabIndex = -1;
    if(row.getAttribute('role') === 'option') {
      row.setAttribute('aria-selected', String(!!row.querySelector('input[type="checkbox"]:checked')));
    }
    if(!row.hasAttribute('aria-label')) {
      const title = row.querySelector('.peer-title, .dialog-title, .selector-recipient-grid-title');
      if(title?.textContent) row.setAttribute('aria-label', title.textContent);
    }
  }
}

function handleNavigation(event) {
  if(!isPickUserNavigationKey(event.key)) return false;
  const rows = visibleRows();
  const current = rows.indexOf(document.activeElement);
  const next = movePickUserSelection(current, event.key, rows.length);
  if(next < 0) return false;
  event.preventDefault();
  event.stopPropagation();
  rows[next].focus();
  rows[next].scrollIntoView({block: 'nearest'});
  return true;
}

function handleKeydown(event) {
  if(handleNavigation(event)) return;
  if(event.key === 'Escape') {
    if(props.popupProps.clearSearch?.()) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if(props.popupProps.canGoBack) {
      event.preventDefault();
      event.stopPropagation();
      props.popupProps.onBack();
    }
    return;
  }
  if((event.key === 'Enter' || event.key === ' ') &&
    document.activeElement?.matches('.row[data-peer-id]') &&
    !event.defaultPrevented) {
    event.preventDefault();
    event.stopPropagation();
    document.activeElement.click();
  }
}

function closeOrBack() {
  if(props.popupProps.canGoBack) props.popupProps.onBack();
  else props.controller.requestClose();
}

function submit(event) {
  void props.controller.runDefaultAction(event);
}

i18n.subscribe(() => languageVersion.value++, lifecycle);
onMounted(() => {
  tabsMount.value.append(props.popupProps.tabsContainer);
  observer = new MutationObserver(enhanceRows);
  observer.observe(tabsMount.value, {childList: true, subtree: true});
  enhanceRows();
  void nextTick(() => props.popupProps.onMounted?.());
});
onBeforeUnmount(() => {
  observer?.disconnect();
  lifecycle.dispose();
});
watch(() => props.popupProps.selectionVersion, () => void nextTick(enhanceRows));
</script>

<template lang="pug">
.pick-user-layout(@keydown.capture="handleKeydown")
  .popup-header
    button.popup-close.btn-icon(
      type="button"
      :aria-label="t(popupProps.canGoBack ? 'Back' : 'Close')"
      @click="closeOrBack"
    )
      span.tgico(aria-hidden="true") {{ getIconContent(popupProps.canGoBack ? 'arrow_prev' : 'close') }}
    h2.popup-title(:id="titleId") {{ t(popupProps.titleLangKey) }}
  .popup-body
    .pick-user-tabs(ref="tabsMount")
    PickUserFolderTabs(
      v-if="popupProps.folderTabs"
      :adapter="popupProps.folderTabs.adapter"
      :controller="popupProps.folderTabs.controller"
      :target="popupProps.folderTabs.target"
    )
  .popup-footer.popup-footer-abitlarger.popup-footer-floating.popup-forward-footer(
    v-if="popupProps.showFooter"
  )
    PickUserForwardFooter(
      v-if="popupProps.footer?.type === 'forward-message'"
      :controller="popupProps.footer.controller"
    )
    button.popup-footer-button.btn-primary(
      v-else=""
      :ref="popupProps.registerFooterButton"
      type="button"
      :class="popupProps.footerButtonProps.color === 'danger' ? 'btn-primary-transparent danger' : 'btn-color-primary'"
      :disabled="popupProps.busy"
      @click="submit"
    ) {{ footerText() }}
</template>

<style lang="scss">
.vue-popup-dialog.popup-forward {
  padding: 1rem;

  .popup-container {
    width: var(--popup-width);
    height: var(--popup-height);
    max-width: 100%;
    max-height: calc(100dvh - 2rem);
  }

  .pick-user-layout {
    display: flex;
    min-height: 0;
    height: 100%;
    flex-direction: column;
  }

  .pick-user-tabs,
  .popup-body {
    min-height: 0;
    height: 100%;
  }

  .pick-user-custom-footer {
    width: 100%;
  }

  .popup-footer-button {
    min-height: 3rem;
  }
}

@media (max-width: 600px) {
  .vue-popup-dialog.popup-forward {
    padding: 0;

    .popup-container {
      width: 100%;
      height: 100dvh;
      max-height: 100dvh;
      border-radius: 0;
    }
  }
}
</style>
