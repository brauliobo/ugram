<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import wrapSticker from '@components/wrappers/sticker';
import rootScope from '@lib/rootScope';
import { getMiddleware } from '@helpers/middleware';
import { getActiveQuickReactions, getQuickReactionValue } from '@components/vueTabs/quickReactionModel';
import { createAdapterLifecycle, createManagerAccess, subscribeToRootScopeEvent } from '@/vue/adapters';
const lifecycle = createAdapterLifecycle();
const managerAccess = createManagerAccess();
const reactionsManager = managerAccess.get('appReactionsManager');
const reactions = ref([]);
const selectedReaction = ref();
const isReady = ref(false);
const iconHosts = new Map();
const iconMiddleware = getMiddleware();
function setIconHost(value, element) {
    if (element)
        iconHosts.set(value, element);
    else
        iconHosts.delete(value);
}
function renderIcon(reaction) {
    return __awaiter(this, void 0, void 0, function* () {
        const host = iconHosts.get(reaction.reaction);
        if (!host || !reaction.static_icon || lifecycle.disposed)
            return;
        host.replaceChildren();
        try {
            const result = yield wrapSticker({
                doc: reaction.static_icon,
                div: host,
                width: 32,
                height: 32,
                static: true,
                withThumb: false,
                group: 'none',
                middleware: iconMiddleware.get()
            });
            yield result.render;
        }
        catch (error) {
            if (!lifecycle.disposed)
                console.error('Failed to render quick reaction icon', error);
        }
    });
}
function renderIcons() {
    return __awaiter(this, void 0, void 0, function* () {
        yield nextTick();
        yield Promise.all(reactions.value.map(renderIcon));
    });
}
function loadReactions() {
    return __awaiter(this, void 0, void 0, function* () {
        const [quickReaction, availableReactions] = yield Promise.all([
            reactionsManager.getQuickReaction(),
            reactionsManager.getAvailableReactions()
        ]);
        if (lifecycle.disposed)
            return;
        reactions.value = getActiveQuickReactions(availableReactions);
        selectedReaction.value = getQuickReactionValue(quickReaction);
        isReady.value = true;
    });
}
function selectReaction(value) {
    return __awaiter(this, void 0, void 0, function* () {
        if (value === selectedReaction.value)
            return;
        const previousValue = selectedReaction.value;
        selectedReaction.value = value;
        try {
            yield reactionsManager.setDefaultReaction({ _: 'reactionEmoji', emoticon: value });
        }
        catch (error) {
            selectedReaction.value = previousValue;
            console.error('Failed to save quick reaction', error);
        }
    });
}
subscribeToRootScopeEvent('quick_reaction', (reaction) => {
    selectedReaction.value = getQuickReactionValue(reaction);
}, lifecycle);
watch(reactions, () => void renderIcons(), { flush: 'post' });
onMounted(() => {
    void loadReactions().catch((error) => {
        if (!lifecycle.disposed)
            console.error('Failed to load quick reactions', error);
    });
});
onBeforeUnmount(() => {
    lifecycle.dispose();
    iconMiddleware.destroy();
    iconHosts.clear();
});</script>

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
