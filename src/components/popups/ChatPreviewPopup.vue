<script setup vapor>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import {createChatPreviewSession} from '@components/popups/chatPreviewSession';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});
const backgroundHost = shallowRef();
const chatHost = shallowRef();
const error = ref('');
const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const peerTitle = ref('');
let session;

const titleId = computed(() => `${props.controller.getSnapshot().testId}-title`);
const title = computed(() => {
  languageVersion.value;
  const preview = i18n.t('ChatList.Context.Preview');
  return peerTitle.value ? `${preview}: ${peerTitle.value}` : preview;
});

onMounted(async() => {
  // NativePopup attaches its dialog element from the parent mounted hook. Wait for that
  // attachment before the session writes per-instance geometry to controller.container.
  await nextTick();
  const options = props.popupProps.options;
  try {
    const factory = props.popupProps.sessionFactory || createChatPreviewSession;
    session = factory({
      backgroundHost: backgroundHost.value,
      chatHost: chatHost.value,
      controller: props.controller,
      options
    });
    props.controller.addEventListener('close', () => session?.beforeDestroy?.(), {once: true});
    peerTitle.value = await getPeerTitle({
      managers: props.controller.managers,
      peerId: options.peerId,
      plainText: true,
      threadId: options.threadId || options.monoforumThreadId,
      useManagers: true
    });
  } catch(cause) {
    error.value = cause instanceof Error ? cause.message : String(cause);
  }
});

i18n.subscribe(() => languageVersion.value++, lifecycle);
onBeforeUnmount(() => {
  lifecycle.dispose();
  session?.destroy?.();
});
</script>

<template lang="pug">
section.chat-preview-wrapper(
  autofocus
  tabindex="0"
  :aria-labelledby="titleId"
  data-testid="chat-preview-surface"
)
  h2.chat-preview-accessible-title(:id="titleId") {{ title }}
  .chat-preview-bg(ref="backgroundHost" aria-hidden="true")
  .chat-preview-content(ref="chatHost")
  p.chat-preview-error(v-if="error" role="alert") {{ error }}
</template>
