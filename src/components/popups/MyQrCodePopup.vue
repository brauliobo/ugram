<script setup vapor>
import {nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import ChatThemesPicker from '@components/vueTabs/ChatThemesPicker.vue';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import {getIconContent} from '@components/icon';
import {paintQrCode} from '@helpers/qrCode/paintQrCode';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {createQrWallpaperSource, paintQrCard} from '@components/popups/myQrCodeCanvas';
import {AVATAR_SIZE, DISPLAY_LAYOUT, EXPORT_LAYOUT, pickThemeSettingsForBase, QR_SIZE} from '@components/popups/myQrCodeModel';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});
const adapterLifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = shallowRef(props.popupProps.model.getSnapshot());
const root = shallowRef();
const canvas = shallowRef();
const avatarHost = shallowRef();
const ready = ref(false);
const copying = ref(false);
const exportCanvas = document.createElement('canvas');
let unsubscribe;
let wallpaper;
let qrCanvas;
let latestBlob;
let wallpaperGeneration = 0;
let qrGeneration = 0;
let blobGeneration = 0;
let avatarObserver;
let readyTimer;
let disposed = false;

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function activeThemeKey() {
  const active = snapshot.value.activeWallPaper;
  return `${String(active.theme?.id ?? '')}:${snapshot.value.baseTheme}:${String(active.wallPaper?.id ?? '')}`;
}

function applyPopupTheme() {
  const active = snapshot.value.activeWallPaper;
  const base = snapshot.value.baseTheme;
  const settings = pickThemeSettingsForBase(active.theme, base);
  const virtualTheme = {
    ...active.theme,
    name: snapshot.value.nightMode ? 'night' : 'day',
    settings: settings ? [settings] : active.theme.settings
  };
  const popup = root.value?.closest('.popup');
  if(popup)
    props.popupProps.themeController.applyTheme(virtualTheme, popup);
}

function paint() {
  if(disposed || !canvas.value)
    return;
  const options = {
    avatarHost: avatarHost.value,
    peer: snapshot.value.peer,
    qrCanvas,
    stops: snapshot.value.activeWallPaper.wallpaperStops,
    username: snapshot.value.username,
    wallpaper
  };
  paintQrCard({...options, layout: DISPLAY_LAYOUT, target: canvas.value});
  paintQrCard({...options, layout: EXPORT_LAYOUT, target: exportCanvas});
  const generation = ++blobGeneration;
  exportCanvas.toBlob((blob) => {
    if(generation === blobGeneration)
      latestBlob = blob || undefined;
  }, 'image/png');
}

async function rebuildWallpaper() {
  const generation = ++wallpaperGeneration;
  try {
    const active = snapshot.value.activeWallPaper;
    const created = await (props.popupProps.createWallpaperSource || createQrWallpaperSource)({
      element: root.value,
      height: EXPORT_LAYOUT.canvasH,
      managers: props.popupProps.managers,
      theme: active.theme,
      wallPaper: active.wallPaper,
      width: EXPORT_LAYOUT.canvasW
    });
    if(generation !== wallpaperGeneration) {
      created.dispose();
      return;
    }
    const previous = wallpaper;
    wallpaper = created;
    previous?.dispose();
    paint();
    ready.value = true;
  } catch(error) {
    if(generation === wallpaperGeneration) {
      paint();
      ready.value = true;
      props.popupProps.onRenderError?.(error);
    }
  }
}

async function rebuildQr() {
  const generation = ++qrGeneration;
  const host = document.createElement('div');
  const constructor = await props.popupProps.loadQrConstructor();
  const renderQr = props.popupProps.paintQrCode || paintQrCode;
  await renderQr({
    QRCodeStylingCtor: constructor,
    background: 'rgba(0,0,0,0)',
    data: snapshot.value.profileUrl,
    foreground: '#000000',
    host,
    logoColor: '#000000',
    pixelRatio: Math.max(window.devicePixelRatio, EXPORT_LAYOUT.dpr),
    size: QR_SIZE
  });
  if(generation !== qrGeneration)
    return;
  const rendered = host.lastChild;
  if(rendered instanceof HTMLCanvasElement) {
    qrCanvas = rendered;
    paint();
  }
}

async function copyQrCode() {
  if(copying.value)
    return;
  copying.value = true;
  try {
    await props.popupProps.copyQrCode(latestBlob, snapshot.value.profileUrl);
  } finally {
    copying.value = false;
  }
}

function observeAvatar() {
  if(!avatarHost.value)
    return;
  const attachPhoto = () => {
    const photo = avatarHost.value?.querySelector('img.avatar-photo');
    if(!photo)
      return;
    if(photo.complete && photo.naturalWidth > 0)
      paint();
    else
      photo.addEventListener('load', paint, {once: true});
  };
  attachPhoto();
  avatarObserver = new MutationObserver(attachPhoto);
  avatarObserver.observe(avatarHost.value, {
    attributeFilter: ['src'],
    attributes: true,
    childList: true,
    subtree: true
  });
}

watch(activeThemeKey, async() => {
  await nextTick();
  applyPopupTheme();
  void rebuildWallpaper();
});

watch(() => snapshot.value.profileUrl, () => void rebuildQr());

onMounted(async() => {
  unsubscribe = props.popupProps.model.subscribe((value) => snapshot.value = value);
  i18n.subscribe(() => languageVersion.value++, adapterLifecycle);
  observeAvatar();
  readyTimer = window.setTimeout(() => {
    ready.value = true;
    paint();
  }, 600);
  await nextTick();
  applyPopupTheme();
  void rebuildWallpaper();
  void rebuildQr();
  void props.popupProps.model.load().catch((error) => props.popupProps.onRenderError?.(error));
});

onBeforeUnmount(() => {
  disposed = true;
  wallpaperGeneration++;
  qrGeneration++;
  blobGeneration++;
  window.clearTimeout(readyTimer);
  avatarObserver?.disconnect();
  wallpaper?.dispose();
  unsubscribe?.();
  adapterLifecycle.dispose();
  props.popupProps.model.dispose();
});
</script>

<template lang="pug">
.my-qr-popup-layout(ref="root" :class="{ready}" data-testid="my-qr-layout")
  .my-qr-popup-hero
    .my-qr-popup-avatar-host(ref="avatarHost" aria-hidden="true")
      component(
        :is="popupProps.avatarComponent || SessionAvatar"
        :middleware="controller.middleware"
        :peer-id="snapshot.peerId"
        :size="AVATAR_SIZE"
      )
    canvas.my-qr-popup-canvas(
      ref="canvas"
      :aria-label="t('QRCode.Title')"
      :height="DISPLAY_LAYOUT.canvasH * DISPLAY_LAYOUT.dpr"
      :style="{aspectRatio: `${DISPLAY_LAYOUT.canvasW} / ${DISPLAY_LAYOUT.canvasH}`}"
      :width="DISPLAY_LAYOUT.canvasW * DISPLAY_LAYOUT.dpr"
      data-testid="my-qr-canvas"
      role="img"
    )
  .my-qr-popup-panel
    .my-qr-popup-header
      button.my-qr-popup-close.btn-icon(
        autofocus
        type="button"
        :aria-label="t('Close')"
        @click="controller.requestClose()"
      )
        span.tgico(aria-hidden="true") {{ getIconContent('close') }}
      h2.my-qr-popup-title(:id="`${popupProps.testId}-title`") {{ t('QRCode.Title') }}
      button.my-qr-popup-mode.btn-icon(
        type="button"
        :aria-label="t('DarkMode')"
        :aria-pressed="snapshot.nightMode"
        data-testid="my-qr-night-mode"
        @click="popupProps.model.setNightMode(!snapshot.nightMode)"
      )
        span.tgico(aria-hidden="true") {{ getIconContent(snapshot.nightMode ? 'darkmode_filled' : 'darkmode') }}
    component.my-qr-popup-themes(
      :is="popupProps.themePickerComponent || ChatThemesPicker"
      :base-theme="snapshot.baseTheme"
      :selected-id="snapshot.selectedThemeId"
      @select="popupProps.model.setSelectedTheme"
    )
    .my-qr-popup-footer
      button.my-qr-popup-copy.btn-primary.btn(
        type="button"
        :aria-busy="copying"
        :disabled="copying"
        data-testid="my-qr-copy"
        @click="copyQrCode"
      )
        span.tgico(aria-hidden="true") {{ getIconContent('copy') }}
        span {{ t('QRCode.Copy') }}
</template>

<style lang="scss">
@use 'responsive-breakpoints' as bp;
.popup-my-qr-native {
  --popup-width: var(--ds-size-384);
  --popup-min-width: var(--ds-size-360);
  --popup-max-width: var(--ds-size-420);
  --popup-border-radius: var(--ds-radius-2xl);

  .popup-container {
    overflow: hidden;
    background: var(--surface-color);
  }
}

.my-qr-popup-layout {
  opacity: 0;
  transition: opacity var(--transition-standard-in);

  &.ready {
    opacity: 1;
  }
}

.my-qr-popup-hero {
  position: relative;
  overflow: hidden;
}

.my-qr-popup-avatar-host {
  position: absolute;
  left: calc(var(--ds-size-offscreen) * -1);
  top: 0;
  width: var(--ds-size-100);
  height: var(--ds-size-100);
  overflow: hidden;
  pointer-events: none;
}

.my-qr-popup-canvas {
  display: block;
  width: 100%;
  height: auto;
}

.my-qr-popup-panel {
  background: var(--surface-color);
}

.my-qr-popup-header {
  display: grid;
  grid-template-columns: var(--ds-space-12) minmax(0, 1fr) var(--ds-space-12);
  align-items: center;
  min-height: var(--ds-space-16);
  padding: var(--ds-space-2) var(--ds-space-3) 0;
}

.my-qr-popup-close,
.my-qr-popup-mode {
  width: var(--ds-space-12);
  height: var(--ds-space-12);
}

.my-qr-popup-title {
  margin: 0 var(--ds-space-2);
  font-size: var(--type-heading-size);
  line-height: var(--type-heading-leading);
  text-align: center;
}

.my-qr-popup-themes {
  margin: 0 calc(var(--ds-space-2) * -1);

  .themes-container {
    padding-inline: var(--ds-space-2);
  }
}

.my-qr-popup-footer {
  padding: var(--ds-space-2) var(--ds-space-4) var(--ds-space-4);
}

.my-qr-popup-copy {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--ds-space-2);
  width: 100%;
  min-height: var(--ds-space-12);
  border-radius: var(--ds-radius-3xl);
}

@media (max-width: bp.$mobile-sm) {
  .popup-my-qr-native {
    --popup-min-width: 0;
    padding: var(--ds-space-2);

    .popup-container {
      width: min(100%, var(--ds-size-384));
      max-height: calc(100dvh - var(--ds-space-4));
    }
  }

  .my-qr-popup-layout {
    max-height: calc(100dvh - var(--ds-space-4));
    overflow: auto;
  }
}
</style>
