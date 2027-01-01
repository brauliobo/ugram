<script setup>
import {onBeforeUnmount, ref, shallowRef} from 'vue';
import backend, {BACKEND_EVENTS} from '@backend';
import Row from '@/vue/common/layout/Row.vue';
import SearchInput from '@/vue/common/inputs/SearchInput.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import StickerPackRows from '@components/vueTabs/StickerPackRows.vue';
import confirmationPopup, {isConfirmationCanceled} from '@components/confirmationPopup';
import {toastNew} from '@components/toast';

defineProps({t: Function});
const emit = defineEmits(['open']);
const sections = [
  ['trending', 'TrendingStickers'],
  ['emoji', 'TrendingEmoji', 'stickers.customEmoji'],
  ['archive', 'ArchivedStickers'],
  ['suggest', 'EmojiSuggestions', 'stickers.emoji']
].filter(([, , feature]) => !feature || backend.supports(feature));
const section = ref('');
const query = ref('');
const loading = ref(false);
const error = ref(false);
const sets = shallowRef([]);
const unread = ref([]);
const languages = ref([]);
const link = ref('');
const more = ref(false);
let offset = 0;
let generation = 0;

const unsubscribe = backend.events.on(BACKEND_EVENTS.STICKERS_INSTALLED, (set) => {
  if(section.value === 'archive') sets.value = sets.value.filter((item) => item.id !== set.id);
});
onBeforeUnmount(unsubscribe);

async function load(next, search = '', append = false) {
  const request = ++generation;
  section.value = next;
  query.value = search;
  loading.value = true;
  error.value = false;
  if(!append) {
    sets.value = [];
    unread.value = [];
    link.value = '';
    languages.value = [];
    more.value = false;
    offset = 0;
  }
  try {
    if(!next) return;
    if(next === 'suggest') {
      const codes = await backend.stickers.getSuggestionLanguages();
      if(request === generation) languages.value = codes;
      return;
    }
    const page = await getPage(next, search, append);
    if(request !== generation) return;
    if(append) offset += page.sets.length;
    more.value = next === 'trending' && !search && (!append || (page.sets.length > 0 && offset < page.count));
    const packs = [...sets.value, ...page.sets.map(({set}) => set)];
    sets.value = [...new Map(packs.map((set) => [set.id, set])).values()];
    if(page.unread) unread.value = [...unread.value, ...page.unread];
  } catch{
    if(request === generation) error.value = true;
  } finally {
    if(request === generation) loading.value = false;
  }
}

async function getPage(next, search, append) {
  if(next === 'archive') return backend.stickers.getArchivedPacks();
  if(append) return backend.stickers.getOlderPacks({offset, limit: 20});
  if(next === 'emoji') {
    return search ? {sets: await backend.stickers.searchEmojiPacks(search)} : backend.stickers.getTrendingEmojiPacks();
  }
  return search ? {sets: await backend.stickers.searchStickerSets(search, false)} : backend.stickers.getTrendingPacks();
}

async function open(set) {
  emit('open', set);
  if(!unread.value.includes(set.id)) return;
  try {
    await backend.stickers.markPacksRead([set.id]);
    unread.value = unread.value.filter((id) => id !== set.id);
  } catch{
    toastNew({langPackKey: 'Error.AnError'});
  }
}

async function suggest(code) {
  const request = ++generation;
  loading.value = true;
  error.value = false;
  link.value = '';
  try {
    const url = await backend.stickers.getSuggestionLink(code);
    if(request === generation) link.value = url;
  } catch{
    if(request === generation) error.value = true;
  } finally {
    if(request === generation) loading.value = false;
  }
}

async function clearReactions() {
  try {
    await confirmationPopup({titleLangKey: 'ClearRecentReactions', button: {langKey: 'Clear', isDanger: true}});
    await backend.stickers.clearRecentReactions();
    toastNew({langPackKey: 'RecentReactionsCleared'});
  } catch(reason) {
    if(!isConfirmationCanceled(reason)) toastNew({langPackKey: 'Error.AnError'});
  }
}
</script>

<template lang="pug">
.sidebar-left-section-container
  .sidebar-left
    .sidebar-left-section
      .sidebar-left-section-content
        template(v-for="[key, label] in sections" :key="key")
          Row(clickable single-line :test-id="'packs-' + key" :aria-expanded="section === key" @click="load(section === key ? '' : key)") {{ t(label) }}
          div(v-if="section === key" :aria-busy="loading")
            SearchInput(input-test-id="pack-search" v-if="key === 'emoji' || key === 'trending'" :placeholder="t('Search')" :model-value="query" @update:model-value="load(key, $event)")
            template(v-if="key === 'suggest'")
              Row(v-for="code in languages" :key="code" :test-id="'suggest-' + code" clickable single-line @click="suggest(code)") {{ code }}
              a.row(v-if="link" :href="link" target="_blank" rel="noopener noreferrer") {{ t('EmojiSuggestionsUrl') }}
            StickerPackRows(v-else :sets="sets" :group="key" :unread="unread" :t="t" @open="open")
            StateBlock(v-if="loading" kind="loading" :message="t('Loading')" compact)
            StateBlock(v-else-if="error" kind="error" :message="t('Error.AnError')" compact)
            StateBlock(v-else-if="!sets.length && !languages.length" kind="empty" :message="t('NoStickersFound')" compact)
            Row(v-if="more && !loading" clickable single-line test-id="older-packs" @click="load(key, '', true)") {{ t('ShowMore') }}
        Row(v-if="backend.supports('reactions')" clickable single-line test-id="clear-recent-reactions" @click="clearReactions") {{ t('ClearRecentReactions') }}
</template>
