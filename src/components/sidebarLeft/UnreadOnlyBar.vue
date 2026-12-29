<script setup>
import {computed, onBeforeUnmount, ref, shallowRef, watch} from 'vue';
import ripple from '@components/ripple';
import Modes from '@config/modes';
import {createI18nAdapter} from '@/vue/adapters/i18n';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import useFoldersSidebar from '@/vue/composables/useFoldersSidebar';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsStack from '@/vue/common/DsStack.vue';

const props = defineProps({
  state: {type: Object, required: true},
  onShowAll: {type: Function, required: true}
});

const {snapshot: sidebarSnapshot} = useFoldersSidebar();
const collapsed = computed(() => Boolean(sidebarSnapshot.value.isSidebarCollapsed));

const i18nLifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const langRevision = shallowRef(i18nAdapter.getSnapshot());
i18nAdapter.subscribe((next) => {
  langRevision.value = next;
}, i18nLifecycle);

const titleText = computed(() => {
  void langRevision.value;
  return i18nAdapter.t('ChatList.UnreadOnly.Title');
});
const showAllLabel = computed(() => {
  void langRevision.value;
  return i18nAdapter.t('ChatList.ShowAllChats');
});

const collapsedTabIndex = Modes.a11y ? undefined : -1;

const collapsedBtnRef = ref(null);
const closeBtnRef = ref(null);

function bindRipple(buttonRef) {
  watch(buttonRef, (element, _prev, onCleanup) => {
    if(!element) return;
    const handle = ripple(element);
    onCleanup(() => {
      handle?.dispose?.();
    });
  }, {flush: 'post'});
}

bindRipple(collapsedBtnRef);
bindRipple(closeBtnRef);

onBeforeUnmount(() => {
  i18nLifecycle.dispose();
});

function handleShowAll() {
  props.onShowAll?.();
}
</script>

<template lang="pug">
.unread-only-container(v-if="state.shown")
  button.unread-only-collapsed-btn.hover-effect(
    v-if="collapsed"
    ref="collapsedBtnRef"
    type="button"
    :tabindex="collapsedTabIndex"
    :aria-label="showAllLabel"
    @click="handleShowAll"
  )
    DsIcon(name="unread" size="xl" accent)
  DsStack.unread-only-bar(v-else-if="!collapsed" direction="row" align="center" gap="sm")
    DsIcon.unread-only-icon(name="unread" size="xl")
    span.unread-only-title {{ titleText }}
    button.btn-icon.close.unread-only-close(
      ref="closeBtnRef"
      type="button"
      :tabindex="-1"
      :aria-label="showAllLabel"
      @click="handleShowAll"
    )
      DsIcon.button-icon(name="close" size="lg")
</template>

<style scoped>
.unread-only-container {
  margin: var(--ds-space-2);
}

.unread-only-collapsed-btn {
  width: 100%;
  height: var(--ds-space-15);
  padding: 0;
  border: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  color: inherit;
  font-size: var(--ds-text-3xl);
  cursor: pointer;
}

.unread-only-bar {
  height: var(--ds-space-10);
  padding-inline: var(--ds-space-3) var(--ds-space-1);
  border-radius: var(--ds-radius-2xl);
  background-color: var(--light-filled-primary-color);
  color: var(--primary-color);
}

.unread-only-icon {
  color: inherit;
}

.unread-only-title {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-weight: var(--font-weight-bold);
}

.unread-only-close {
  flex: 0 0 auto;
  padding: var(--ds-space-1-5);
  color: inherit;
}
</style>
