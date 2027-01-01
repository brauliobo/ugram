<script setup>
import {onMounted, ref, shallowRef} from 'vue';
import useAppearanceAction from '@components/appearance/useAppearanceAction';
import backend from '@backend';
import {createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import requestWallpaperFile from '@components/appearance/requestWallpaperFile';
import ThemePreview from '@components/appearance/ThemePreview.vue';
import WallpaperTile from '@components/appearance/WallpaperTile.vue';
import themeController from '@helpers/themeController';
import {getAppState} from '@stores/appStateSource';
import resolveChatBackground from '@components/chat/resolveChatBackground';

const props = defineProps({peerId: Number, close: Function});
const {t} = createI18nAdapter();
const themes = shallowRef([]);
const wallpapers = shallowRef([]);
const theme = shallowRef();
const wallpaper = shallowRef();
const cursor = ref();
const mode = ref('');
const {busy, failed, run} = useAppearanceAction();
let appliedTheme;
const premium = backend.session.peekPremium();

async function loadGifts() {
  const page = await backend.themes.getGiftThemes(cursor.value);
  themes.value = themes.value.concat(page.themes.map(backend.model.wallpaper.giftTheme));
  cursor.value = page.nextCursor;
}

onMounted(() => run(async() => {
  const [full, choices, papers] = await Promise.all([
    backend.profile.getFull({peerId: props.peerId}),
    backend.themes.getChatThemes(),
    backend.themes.getWallpapers()
  ]);
  themes.value = choices.filter((item) => item.emoticon && themeController.getThemeSettings(item));
  wallpapers.value = papers;
  const current = resolveChatBackground(full, getAppState().accountThemes);
  appliedTheme = current.theme || themes.value.find((item) => item.emoticon === backend.model.peer.chatThemeEmoji(full));
  theme.value = appliedTheme;
  wallpaper.value = current.wallPaper;
  await loadGifts();
}));

function selectTheme(item) {
  mode.value = 'theme';
  theme.value = item;
  wallpaper.value = undefined;
}

function selectWallpaper(item) {
  mode.value = 'wallpaper';
  theme.value = appliedTheme;
  wallpaper.value = item;
}

async function upload() {
  const file = await requestWallpaperFile();
  if(!file) return;
  await run(async() => {
    const item = await backend.themes.uploadWallpaper({file, forChat: true});
    wallpapers.value = [item, ...wallpapers.value];
    selectWallpaper(item);
  });
}

function apply(forBoth) {
  return run(async() => {
    if(mode.value === 'theme') {
      await backend.themes.setChatTheme(props.peerId, theme.value);
      if(backend.profile.peekFull(props.peerId)?.wallpaper) {
        await backend.themes.setChatWallpaper(props.peerId, {});
      }
    } else {
      await backend.themes.setChatWallpaper(props.peerId, {wallpaper: wallpaper.value, forBoth});
    }
    props.close();
  });
}
</script>

<template lang="pug">
.appearance(:aria-busy="busy")
  ThemePreview(:theme="theme" :wallpaper="wallpaper")
  span(v-if="busy" role="status") {{ t('Loading') }}
  span(v-if="failed" role="alert") {{ t('ChatAppearanceError') }}
  strong {{ t('ChatThemeForBoth') }}
  .choices
    Button(variant="ghost" size="sm" :disabled="busy" @click="selectTheme()") {{ t('Appearance.Reset') }}
    button.choice(v-for="item in themes" :key="item.id" :aria-pressed="theme?.id === item.id" :disabled="busy" @click="selectTheme(item)") {{ item.emoticon || item.title }}
    Button(v-if="cursor" variant="ghost" :disabled="busy" @click="run(loadGifts)") {{ t('Community.LoadMore') }}
  strong {{ t('ChatBackground') }}
  Button(variant="ghost" :disabled="busy" @click="upload") {{ t('ChatBackground.UploadWallpaper') }}
  .papers
    WallpaperTile(v-for="item in wallpapers" :key="item.id" :item="item" :active="item.id === wallpaper?.id" :disabled="busy" @click="selectWallpaper(item)")
  Button(variant="ghost" :disabled="busy" @click="selectWallpaper()") {{ t('ResetChatWallpaper') }}
  Button(v-if="mode" :disabled="busy" @click="apply(false)") {{ t(mode === 'theme' || !wallpaper ? 'Apply' : 'WallpaperForMe') }}
  Button(v-if="mode === 'wallpaper' && wallpaper && premium" :disabled="busy" @click="apply(true)") {{ t('WallpaperForBoth') }}
</template>

<style scoped>
.appearance { display: grid; gap: var(--ds-space-3); }
.choices { display: flex; flex-wrap: wrap; gap: var(--ds-space-1); }
.choice {
  background: var(--surface-color);
  color: var(--primary-text-color);
  font-size: 1.25rem;
  padding: var(--ds-space-2);
  border-radius: var(--ds-radius-md);
  cursor: pointer;
}
.choice[aria-pressed=true] { box-shadow: inset 0 0 0 2px var(--primary-color); }
.papers {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--ds-space-2);
  max-height: 11rem;
  overflow: auto;
}
</style>
