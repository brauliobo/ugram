<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, toRaw} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import wrapSticker from '@components/wrappers/sticker';
import LazyLoadQueue from '@components/lazyLoadQueue';
import {putPreloader} from '@components/putPreloader';
import animationIntersector from '@components/animationIntersector';
import appImManager from '@lib/appImManager';
import mediaSizes from '@helpers/mediaSizes';
import {i18n} from '@lib/langPack';
import findUpClassName from '@helpers/dom/findUpClassName';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import {canEditPack, showStickerEditor} from '@components/popups/stickerEditor';
import {toastNew} from '@components/toast';
import createStickersContextMenu from '@helpers/dom/createStickersContextMenu';
import attachStickerViewerListeners from '@components/stickerViewer';
import Row from '@components/row';
import wrapCustomEmoji from '@components/wrappers/customEmoji';
import emoticonsDropdown from '@components/emoticonsDropdown';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import {copyTextToClipboard} from '@helpers/clipboard';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import {onMediaCaptionClick} from '@components/mediaViewer/onMediaCaptionClick';
import DEBUG from '@config/debug';
import appDownloadManager from '@lib/appDownloadManager';
import pause from '@helpers/schedulers/pause';
import toArray from '@helpers/array/toArray';
import ListenerSetter from '@helpers/listenerSetter';
import backend, {BACKEND_EVENTS} from '@backend';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});

const controller = toRaw(props.controller);
const popupProps = toRaw(props.popupProps);
const ANIMATION_GROUP = popupProps.animationGroup;
const i18nAdapter = createI18nAdapter();
const i18nLifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const unsubscribeI18n = i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, i18nLifecycle);

const titleHost = shallowRef();
const menuHost = shallowRef();
const scrollableHost = shallowRef();
const preloaderHost = shallowRef();
const containersHost = shallowRef();
const footerTextHost = shallowRef();

const isLoaded = ref(false);
const isAdd = ref(false);
const isSubmitting = ref(false);

const closeIcon = getIconContent('close');
const closeLabel = computed(() => {
  languageVersion.value;
  return i18nAdapter.t('Close');
});
const footerButtonClass = computed(() => {
  if(!isLoaded.value) {
    return 'btn-transparent primary text-bold';
  }
  return isAdd.value ? 'btn-color-primary' : 'btn-primary-transparent danger';
});

const listenerSetter = new ListenerSetter();
const updateAddedMap = {};
let isEmojis = popupProps.isEmojisInitial;
let sets = [];
let rawSetsRef = [];
let containerClickTarget;
let onContainerClick;
let destroyContextMenu;

const setFooterText = (node) => {
  footerTextHost.value?.replaceChildren(node);
};

const updateButton = () => {
  let buttonAppend;
  let add;
  if(sets.length === 1) {
    const firstSet = sets[0];
    buttonAppend = i18n(isEmojis ? 'EmojiCount' : 'Stickers', [firstSet.count]);
    add = !backend.model.media.stickerSetDetails(firstSet)?.installedDate;
  } else {
    const installed = sets.filter((set) => backend.model.media.stickerSetDetails(set)?.installedDate);
    let count;
    if(sets.length === installed.length) {
      add = false;
      count = sets.length;
    } else {
      add = true;
      count = sets.length - installed.length;
    }
    buttonAppend = i18n('EmojiPackCount', [count]);
  }
  isAdd.value = add;
  setFooterText(i18n(add ? 'AddStickersCount' : 'RemoveStickersCount', [buttonAppend]));
};

const onStickerSetUpdate = (set) => {
  const idx = sets.findIndex((s) => s.id === set.id);
  if(idx === -1) return;
  sets[idx] = set;
  updateAddedMap[set.id]?.(!!backend.model.media.stickerSetDetails(set)?.installedDate);
  updateButton();
};

const createStickerSetElements = (set) => {
  const container = document.createElement('div');
  container.classList.add('sticker-set');
  let headerRow;
  let setUpdateAdded;
  if(set) {
    headerRow = new Row({
      title: wrapRichText(set.title),
      subtitle: i18n(backend.model.media.isStickerSetEmojis(set) ? 'EmojiCount' : 'Stickers', [set.count]),
      buttonRight: true
    });
    setUpdateAdded = (added) => {
      headerRow.buttonRight.replaceChildren(i18n(added ? 'Stickers.SearchAdded' : 'Stickers.SearchAdd'));
      headerRow.buttonRight.classList.toggle('active', added);
    };
    setUpdateAdded(!!backend.model.media.stickerSetDetails(set)?.installedDate);
    container.append(headerRow.container);
  }
  const itemsContainer = document.createElement('div');
  itemsContainer.classList.add('sticker-set-stickers');
  container.append(itemsContainer);
  return {container, headerRow, updateAdded: setUpdateAdded, itemsContainer};
};

const onStickersClick = async(e) => {
  const chatInput = popupProps.chatInput;
  if(!chatInput?.chat?.peerId) return;
  const target = findUpClassName(e.target, 'sticker-set-sticker') || findUpClassName(e.target, 'custom-emoji');
  if(!target) return;
  const docId = target.dataset.docId;
  let emoji;
  if(isEmojis) {
    emoji = {docId, emoji: target.dataset.stickerEmoji};
    if(!chatInput.emoticonsDropdown.canUseEmoji(emoji, true)) return;
  }
  const shouldHide = isEmojis ?
    chatInput.onEmojiSelected(emoji, false) :
    await appImManager.chat.input.sendMessageWithDocument({document: docId, target});
  if(shouldHide) {
    controller.hide();
  }
};

const onFooterClick = async() => {
  if(!isLoaded.value || isSubmitting.value || controller.destroyed) return;
  isSubmitting.value = true;
  try {
    await backend.stickers.toggleStickerSets(rawSetsRef.map((set) => set.set));
    controller.hide();
  } catch(err) {
    console.log('popup button error', err);
    isSubmitting.value = false;
  }
};

const loadStickerSet = async() => {
  const middleware = controller.middleware;
  try {
    const inputs = toArray(popupProps.stickerSetInput);
    const setsPromises = inputs.map((input) => backend.stickers.getStickerSet(input));
    let rawSets = await Promise.all(setsPromises);
    if(!middleware()) return;

    let firstSet = rawSets[0];
    if(rawSets.length === 1 && !firstSet) {
      toastNew({langPackKey: isEmojis ? 'AddEmojiNotFound' : 'StickerSet.DontExist'});
      controller.hide();
      return;
    }

    rawSets = rawSets.filter(Boolean);
    firstSet = rawSets[0];
    if(!firstSet) {
      controller.hide();
      return;
    }

    sets = rawSets.map((set) => set.set);
    rawSetsRef = rawSets;
    isEmojis ??= backend.model.media.isStickerSetEmojis(firstSet.set);

    const scrollableEl = scrollableHost.value;
    attachClickEvent(scrollableEl, onStickersClick, {listenerSetter});
    const contextMenu = createStickersContextMenu({
      listenTo: scrollableEl,
      chatInput: popupProps.chatInput,
      isPack: true,
      isEmojis,
      onSend: () => controller.hide()
    });
    destroyContextMenu = contextMenu.destroy;
    middleware.onClean(destroyContextMenu);
    animationIntersector.setOnlyOnePlayableGroup(ANIMATION_GROUP);

    const lazyLoadQueue = new LazyLoadQueue();
    const loadPromises = [];
    const containersPromises = rawSets.map(async(set) => {
      const {container, itemsContainer, headerRow, updateAdded: setUpdateAdded} = createStickerSetElements(rawSets.length > 1 ? set.set : undefined);
      if(headerRow) {
        attachClickEvent(headerRow.buttonRight, () => {
          backend.stickers.toggleStickerSet(set.set);
        }, {listenerSetter});
      }
      updateAddedMap[set.set.id] = setUpdateAdded;
      let divs;
      const docs = set.documents.filter((doc) => backend.model.media.isDocument(doc));
      if(isEmojis) {
        const fragment = wrapCustomEmoji({
          docIds: docs.map((doc) => doc.id),
          loadPromises,
          animationGroup: ANIMATION_GROUP,
          customEmojiSize: mediaSizes.active.esgCustomEmoji,
          middleware
        });
        Array.from(fragment.children).slice(1).forEach((element) => {
          const span = document.createElement('span');
          span.classList.add('super-emoji', 'super-emoji-custom');
          element.replaceWith(span);
          span.append(element);
        });
        divs = [fragment];
        itemsContainer.classList.replace('sticker-set-stickers', 'super-emojis');
        itemsContainer.classList.add('is-emojis');
      } else {
        divs = await Promise.all(docs.map(async(doc) => {
          const div = document.createElement('div');
          div.classList.add('sticker-set-sticker');
          const size = mediaSizes.active.popupSticker.width;
          await wrapSticker({
            doc,
            div,
            lazyLoadQueue,
            group: ANIMATION_GROUP,
            play: true,
            loop: true,
            width: size,
            height: size,
            withLock: true,
            loadPromises,
            middleware
          });
          return div;
        }));
      }
      itemsContainer.append(...divs.filter(Boolean));
      return container;
    });

    const containers = await Promise.all(containersPromises);
    await Promise.all(loadPromises);
    if(!middleware()) return;

    const title = rawSets.length === 1 ?
      wrapRichText(firstSet.set.title) :
      i18n('Emoji');
    updateButton();

    const buttons = [{
      icon: 'copy',
      text: 'CopyLink',
      onClick: () => {
        const prefix = `https://t.me/${isEmojis ? 'addemoji' : 'addstickers'}/`;
        const text = rawSets.map((set) => prefix + backend.model.media.stickerSetDetails(set.set)?.shortName).join('\n');
        copyTextToClipboard(text);
      }
    }];
    if(rawSets.length === 1 && canEditPack(firstSet.set)) {
      buttons.push({
        icon: 'edit',
        text: 'EditStickerPack',
        onClick: () => controller.hideWithCallback(() => showStickerEditor({set: firstSet.set}))
      });
    }
    if(DEBUG) {
      buttons.push({
        icon: 'download',
        text: 'MediaViewer.Context.Download',
        onClick: async() => {
          for(const set of rawSets) {
            for(const doc of set.documents) {
              appDownloadManager.downloadToDisc({media: doc});
              await pause(100);
            }
          }
        }
      });
    }

    const buttonMenu = ButtonMenuToggle({
      listenerSetter,
      buttons,
      direction: 'bottom-left'
    });

    titleHost.value?.replaceChildren(title);
    menuHost.value?.replaceChildren(buttonMenu);
    containersHost.value?.replaceChildren(...containers);
    isLoaded.value = true;
  } catch(error) {
    if(!middleware()) return;
    isLoaded.value = true;
    toastNew({langPackKey: 'Error.AnError'});
    controller.hide();
  }
};

const stickerSetUnsubscribes = [];

onMounted(async() => {
  emoticonsDropdown.setIgnoreMouseOut('popup', true);
  stickerSetUnsubscribes.push(
    backend.events.on(BACKEND_EVENTS.STICKERS_INSTALLED, onStickerSetUpdate),
    backend.events.on(BACKEND_EVENTS.STICKERS_DELETED, onStickerSetUpdate)
  );

  await nextTick();
  titleHost.value?.replaceChildren(i18n('Loading'));
  setFooterText(i18n('Loading'));
  if(preloaderHost.value) {
    putPreloader(preloaderHost.value, true);
  }
  if(scrollableHost.value) {
    attachStickerViewerListeners({listenTo: scrollableHost.value, listenerSetter});
  }
  containerClickTarget = controller.container;
  if(containerClickTarget) {
    onContainerClick = (e) => {
      const callback = onMediaCaptionClick(containerClickTarget, e);
      if(callback) {
        popupProps.deferredCloseCallbacks.push(callback);
        controller.hide();
        return false;
      }
    };
    containerClickTarget.addEventListener('click', onContainerClick, {capture: true});
  }
  void loadStickerSet();
});

onBeforeUnmount(() => {
  unsubscribeI18n();
  i18nLifecycle.dispose();
  stickerSetUnsubscribes.forEach((unsubscribe) => unsubscribe());
  if(containerClickTarget && onContainerClick) {
    containerClickTarget.removeEventListener('click', onContainerClick, {capture: true});
  }
  emoticonsDropdown.setIgnoreMouseOut('popup', false);
  animationIntersector.setOnlyOnePlayableGroup();
  listenerSetter.removeAll();
});
</script>

<template lang="pug">
.popup-header
  button.btn-icon.popup-close(type="button" :aria-label="closeLabel" @click="controller.requestClose()")
    span.tgico(aria-hidden="true") {{ closeIcon }}
  .popup-title(ref="titleHost" dir="auto")
  .popup-stickers-menu(ref="menuHost")
.popup-body
  .popup-scrollable.scrollable.scrollable-y(ref="scrollableHost" :class="{'is-loading': !isLoaded}")
    .popup-stickers-preloader(v-if="!isLoaded" ref="preloaderHost")
    .popup-stickers-sets(ref="containersHost")
.popup-footer.popup-footer-abitlarger(:class="{'popup-footer-floating': isLoaded}")
  button.popup-footer-button.btn-primary(
    type="button"
    :class="footerButtonClass"
    :disabled="!isLoaded || isSubmitting"
    @click="onFooterClick"
  )
    span(ref="footerTextHost")
</template>

<style scoped>
.popup-stickers-menu {
  display: contents;
}

.popup-scrollable {
  overflow-y: auto;
}
</style>

<style lang="scss">
@use "@/scss/shared" as *;

.popup-stickers {
  $parent: ".popup";
  --popup-width: var(--ds-size-420);
  --popup-max-height: var(--ds-size-420);
  --popup-footer-gradient-start: 0%;

  #{$parent} {
    &-scrollable {
      padding-bottom: var(--popup-footer-height);

      &.is-loading {
        min-height: var(--ds-size-144);
        position: relative;
      }
    }
  }

  .super-emojis {
    padding: 0 var(--ds-space-2);
  }

  .sticker-set {
    margin: var(--ds-space-px) 0;

    .row-title {
      font-weight: var(--font-weight-bold);
    }

    &-stickers {
      --per-row: 5;
      --item-size: var(--popup-sticker-size);
      padding: 0 var(--ds-space-1);
      display: grid;
      grid-template-columns: repeat(var(--per-row), 1fr);
      position: relative;

      @include respond-to(handhelds) {
        --per-row: 4;
      }

      .media-sticker-wrapper {
        width: var(--item-size);
        height: var(--item-size);
        margin-bottom: var(--ds-space-0-5);
        justify-self: center;
        cursor: pointer;
        position: relative;

        @include respond-to(handhelds) {
          margin-bottom: var(--ds-space-2);
        }

        @include hover() {
          border-radius: var(--ds-radius-lg);
          background-color: var(--light-secondary-text-color);
        }
      }
    }
  }
}
</style>
