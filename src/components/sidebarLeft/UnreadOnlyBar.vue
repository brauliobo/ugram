<script setup vapor>
import {computed, onBeforeUnmount, ref, shallowRef, watch} from 'vue';
import {getIconContent} from '@components/icon';
import ripple from '@components/ripple';
import collapsedPanelStyles from '@components/sidebarLeft/collapsedPanelButton.module.scss';
import styles from '@components/sidebarLeft/unreadOnlyBar.module.scss';
import Modes from '@config/modes';
import {createI18nAdapter} from '@/vue/adapters/i18n';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import useFoldersSidebar from '@/vue/composables/useFoldersSidebar';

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

const unreadIcon = getIconContent('unread');
const closeIcon = getIconContent('close');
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
div(v-if="state.shown" :class="styles.container")
  button(
    v-if="collapsed"
    ref="collapsedBtnRef"
    type="button"
    :class="[collapsedPanelStyles.button, 'hover-effect']"
    :tabindex="collapsedTabIndex"
    :aria-label="showAllLabel"
    @click="handleShowAll"
  )
    span(:class="['tgico', styles.collapsedIcon]") {{ unreadIcon }}
  div(v-else-if="!collapsed" :class="styles.bar")
    span(:class="['tgico', styles.icon]") {{ unreadIcon }}
    span(:class="styles.title") {{ titleText }}
    button(
      ref="closeBtnRef"
      type="button"
      :class="['btn-icon', 'close', styles.close]"
      :tabindex="-1"
      :aria-label="showAllLabel"
      @click="handleShowAll"
    )
      span.tgico.button-icon {{ closeIcon }}
</template>
