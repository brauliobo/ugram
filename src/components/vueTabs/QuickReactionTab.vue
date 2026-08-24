<script setup lang="ts">
import {nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import type {AvailableReaction, Reaction} from '@layer';
import wrapSticker from '@components/wrappers/sticker';
import rootScope from '@lib/rootScope';
import {getMiddleware} from '@helpers/middleware';
import {
  getActiveQuickReactions,
  getQuickReactionValue
} from '@components/vueTabs/quickReactionModel';
import {
  createAdapterLifecycle,
  createManagerAccess,
  subscribeToRootScopeEvent
} from '@/vue/adapters';

const lifecycle = createAdapterLifecycle();
const managerAccess = createManagerAccess();
const reactionsManager = managerAccess.get('appReactionsManager');
const reactions = ref<AvailableReaction[]>([]);
const selectedReaction = ref<string>();
const isReady = ref(false);
const iconHosts = new Map<string, HTMLDivElement>();
const iconMiddleware = getMiddleware();

function setIconHost(value: string, element: Element | null) {
  if(element) iconHosts.set(value, element as HTMLDivElement);
  else iconHosts.delete(value);
}

async function renderIcon(reaction: AvailableReaction) {
  const host = iconHosts.get(reaction.reaction);
  if(!host || !reaction.static_icon || lifecycle.disposed) return;

  host.replaceChildren();
  try {
    const result = await wrapSticker({
      doc: reaction.static_icon,
      div: host,
      width: 32,
      height: 32,
      static: true,
      withThumb: false,
      group: 'none',
      middleware: iconMiddleware.get()
    });
    await result.render;
  } catch(error) {
    if(!lifecycle.disposed) console.error('Failed to render quick reaction icon', error);
  }
}

async function renderIcons() {
  await nextTick();
  await Promise.all(reactions.value.map(renderIcon));
}

async function loadReactions() {
  const [quickReaction, availableReactions] = await Promise.all([
    reactionsManager.getQuickReaction(),
    reactionsManager.getAvailableReactions()
  ]);
  if(lifecycle.disposed) return;

  reactions.value = getActiveQuickReactions(availableReactions);
  selectedReaction.value = getQuickReactionValue(quickReaction);
  isReady.value = true;
}

async function selectReaction(value: string) {
  if(value === selectedReaction.value) return;

  const previousValue = selectedReaction.value;
  selectedReaction.value = value;
  try {
    await reactionsManager.setDefaultReaction({_: 'reactionEmoji', emoticon: value});
  } catch(error) {
    selectedReaction.value = previousValue;
    console.error('Failed to save quick reaction', error);
  }
}

subscribeToRootScopeEvent('quick_reaction', (reaction: Reaction) => {
  selectedReaction.value = getQuickReactionValue(reaction);
}, lifecycle);

watch(reactions, () => void renderIcons(), {flush: 'post'});

onMounted(() => {
  void loadReactions().catch((error) => {
    if(!lifecycle.disposed) console.error('Failed to load quick reactions', error);
  });
});

onBeforeUnmount(() => {
  lifecycle.dispose();
  iconMiddleware.destroy();
  iconHosts.clear();
});
</script>

<template lang="pug">
div.quick-reaction-settings(data-testid="quick-reaction-settings" :aria-busy="!isReady")
  .sidebar-left-section-container
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          template(v-for="reaction in reactions" :key="reaction.reaction")
            label.row.no-subtitle.row-clickable.hover-effect.row-with-padding(
              :data-reaction="reaction.reaction"
              data-testid="quick-reaction-option"
            )
              label.radio-field.radio-field-right
                input(
                  type="radio"
                  name="quick-reaction"
                  :value="reaction.reaction"
                  :checked="selectedReaction === reaction.reaction"
                  :aria-label="reaction.title"
                  @change="selectReaction(reaction.reaction)"
                )
                .radio-field-main.quick-reaction-title {{ reaction.title }}
              .row-media.row-media-small.quick-reaction-sticker(:ref="element => setIconHost(reaction.reaction, element)")
</template>
