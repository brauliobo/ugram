<script setup>
import {BackendErrorKind, StoryRight} from '@backend/model';
import {nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import TextField from '@/vue/common/inputs/TextField.vue';
import confirmationPopup, {isConfirmationCanceled} from '@components/confirmationPopup';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import {toastNew} from '@components/toast';
import {createMyStoriesController} from '@components/vueTabs/myStoriesModel';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import backend from '@backend';

const props = defineProps({
  tab: {type: Object, required: true},
  payload: {type: Object, required: true},
  adapter: {type: Object, required: true},
  navigation: {type: Object, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const animationHost = ref();
const grid = ref();
const menuOpen = ref(false);
const authoring = ref(false);
const draggedAlbumId = ref();
const snapshot = ref({
  isArchive: !!props.payload.isArchive,
  archiveCaption: props.payload.isArchive && !props.payload.chatId ? 'ProfileStoriesArchiveHint' : undefined,
  status: 'loading',
  items: [],
  selectedIds: [],
  selectedCount: 0,
  selecting: false,
  canPin: false,
  canDelete: false,
  isReady: false,
  isEmpty: false,
  hasMore: false,
  loadingMore: false,
  pendingAction: false,
  albums: [],
  albumsLoading: false,
  albumsError: undefined,
  albumsReordering: false
});
let controller;
let animationCleanup;
let previousOnScrolledBottom;

i18nAdapter.subscribe(() => languageVersion.value++, lifecycle);

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function isSelected(id) {
  return snapshot.value.selectedIds.includes(id);
}

function closeMenu() {
  menuOpen.value = false;
}

function openArchive() {
  closeMenu();
  void props.navigation.openArchive({...props.payload, isArchive: true});
}

function selectAll() {
  closeMenu();
  controller.selectAll();
}

function canGoLive() {
  const peerId = props.adapter.peerId;
  return !snapshot.value.isArchive && backend.supports('calls.livestream') &&
    backend.model.story.hasRights(backend.peers.peek(peerId), undefined, StoryRight.SEND, backend.session.peekMyId());
}

async function goLive() {
  closeMenu();
  const {showRtmpStartStreamPopup} = await import('@components/rtmp/adminPopup');
  showRtmpStartStreamPopup({peerId: props.adapter.peerId, story: true});
}

async function createStory() {
  closeMenu();
  if(authoring.value || !props.navigation.openStoryAuthoring)
    return;
  authoring.value = true;
  try {
    const sent = await props.navigation.openStoryAuthoring({peerId: props.adapter.peerId});
    if(sent)
      await controller.retry();
  }
  catch(_) {
    toastNew({langPackKey: 'Error.AnError'});
  }
  finally {
    authoring.value = false;
  }
}

function activateStory(story, event) {
  if(snapshot.value.selecting)
    controller.toggleSelection(story.id);
  else
    controller.openStory(story.id, event.currentTarget);
}

const editingAlbum = ref();
const albumTitle = ref('');
const savingAlbum = ref(false);

function editAlbum(album) {
  closeMenu();
  editingAlbum.value = {id: backend.model.story.albumId(album)};
  albumTitle.value = album?.title || '';
}

async function changeAlbum(action) {
  savingAlbum.value = true;
  try {
    await action();
    editingAlbum.value = undefined;
  } catch(error) {
    if(!isConfirmationCanceled(error)) toastNew({langPackKey: 'Error.AnError'});
  } finally {
    savingAlbum.value = false;
  }
}

function saveAlbum() {
  const title = albumTitle.value.trim();
  const albumId = editingAlbum.value.id;
  if(title) void changeAlbum(() => controller.saveAlbum({albumId, title}));
}

function deleteAlbum() {
  const id = editingAlbum.value.id;
  void changeAlbum(async() => {
    await confirmationPopup({
      titleLangKey: 'Stories.Albums.Delete',
      descriptionLangKey: 'Stories.Albums.DeleteConfirm',
      button: {langKey: 'Delete', isDanger: true}
    });
    await controller.deleteAlbum(id);
  });
}

async function openAlbum(album, event) {
  if(snapshot.value.selecting) {
    const albumId = backend.model.story.albumId(album);
    return changeAlbum(() => controller.saveAlbum({albumId}));
  }
  try {
    const opened = await controller.openAlbum(backend.model.story.albumId(album), event.currentTarget);
    if(!opened) toastNew({langPackKey: 'Stories.Albums.EmptySubtitle'});
  }
  catch(_) {
    toastNew({langPackKey: 'Error.AnError'});
  }
}

function dragAlbum(album) {
  draggedAlbumId.value = backend.model.story.albumId(album);
}

function dropAlbum(album) {
  const sourceId = draggedAlbumId.value;
  draggedAlbumId.value = undefined;
  if(sourceId !== undefined)
    void controller.moveAlbumBefore(sourceId, backend.model.story.albumId(album));
}

function moveAlbumWithKeyboard(album, index, event) {
  if(!event.altKey || !['ArrowLeft', 'ArrowRight'].includes(event.key))
    return;
  event.preventDefault();
  const isRight = event.key === 'ArrowRight';
  const target = snapshot.value.albums[index + (isRight ? 1 : -1)];
  if(!target)
    return;
  const albumId = backend.model.story.albumId(album);
  const targetId = backend.model.story.albumId(target);
  void controller.moveAlbumBefore(isRight ? targetId : albumId, isRight ? albumId : targetId);
}

function storyKeydown(story, index, event) {
  if(event.key === 'Enter') {
    event.preventDefault();
    activateStory(story, event);
    return;
  }
  if(event.key === ' ') {
    event.preventDefault();
    controller.toggleSelection(story.id);
    return;
  }
  if(event.key === 'Delete' && isSelected(story.id)) {
    event.preventDefault();
    void deleteSelected();
    return;
  }
  const columns = 3;
  const offsets = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns};
  if(offsets[event.key] === undefined)
    return;
  event.preventDefault();
  const nextIndex = Math.max(0, Math.min(snapshot.value.items.length - 1, index + offsets[event.key]));
  grid.value?.querySelector(`[data-story-index="${nextIndex}"]`)?.focus();
}

async function moveSelected() {
  if(await controller.moveSelected()) {
    toastNew({
      langPackKey: snapshot.value.isArchive ? 'StorySavedTitle' : 'StoryArchived',
      langPackArguments: [snapshot.value.selectedCount]
    });
  }
}

async function pinSelected() {
  try {
    await controller.pinSelected(true);
  }
  catch(error) {
    if(backend.model.error.kind(error) === BackendErrorKind.STORY_LIMIT)
      toastNew({langPackKey: 'StoriesPinLimit', langPackArguments: [+error.message]});
    else
      toastNew({langPackKey: 'Error.AnError'});
  }
}

async function confirmDelete(count) {
  try {
    await confirmationPopup({
      titleLangKey: count === 1 ? 'DeleteStoryTitle' : 'DeleteStoriesTitle',
      descriptionLangKey: count === 1 ? 'DeleteStorySubtitle' : 'DeleteStoriesSubtitle',
      descriptionLangArgs: [count],
      button: {langKey: 'Delete', isDanger: true}
    });
    return true;
  }
  catch(_) {
    return false;
  }
}

async function deleteSelected() {
  await controller.deleteSelected(props.adapter.confirmDelete || confirmDelete);
}

async function ensureEmptyAnimation() {
  if(snapshot.value.isArchive || !snapshot.value.isEmpty || animationCleanup)
    return;
  await nextTick();
  if(lifecycle.disposed || !animationHost.value)
    return;
  animationCleanup = await props.adapter.loadAnimation(animationHost.value, props.payload);
}

watch(() => snapshot.value.isEmpty, () => void ensureEmptyAnimation());

onMounted(async() => {
  props.tab.header.classList.add('with-border');
  props.tab.container.classList.add('chat-folders-container', `${snapshot.value.isArchive ? 'archive' : 'my'}-stories-container`);
  controller = createMyStoriesController({
    payload: props.payload,
    peerId: props.adapter.peerId,
    events: props.adapter.events,
    resolvePreview: props.adapter.resolvePreview,
    openStory: props.navigation.openStory
  });
  lifecycle.onDispose(controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot));
  previousOnScrolledBottom = props.tab.scrollable.onScrolledBottom;
  props.tab.scrollable.onScrolledBottom = () => void controller.loadMore();
  if(snapshot.value.chatId && props.navigation.getArchiveCaption) {
    try {
      const caption = await props.navigation.getArchiveCaption(snapshot.value.chatId);
      if(!lifecycle.disposed)
        controller.setArchiveCaption(caption);
    } catch{
      // Keep default archive caption if peer metadata lookup fails.
    }
  }
  void controller.start();
  void ensureEmptyAnimation();
});

onBeforeUnmount(() => {
  props.tab.scrollable.onScrolledBottom = previousOnScrolledBottom;
  animationCleanup?.();
  props.tab.header.classList.remove('with-border');
  props.tab.container.classList.remove('chat-folders-container', 'archive-stories-container', 'my-stories-container');
  lifecycle.dispose();
  controller?.dispose();
});
</script>

<template lang="pug">
Teleport(:to="tab.header")
  .my-stories-header-actions(v-if="!snapshot.selecting")
    Button.btn-icon(
      variant="subtle"
      icon="more"
      icon-only
      test-id="my-stories-menu"
      :aria-label="t('More')"
      :aria-expanded="menuOpen"
      @click="menuOpen = !menuOpen"
    )
    .btn-menu.bottom-left.active(v-if="menuOpen" role="menu" data-testid="my-stories-menu-options")
      button.btn-menu-item(v-if="!snapshot.isArchive" type="button" role="menuitem" data-testid="my-stories-create" :disabled="authoring" @click="createStory") {{ t(authoring ? 'Loading' : 'Story') }}
      button.btn-menu-item(v-if="canGoLive()" type="button" role="menuitem" data-testid="story-go-live" @click="goLive") {{ t('Story.GoLive') }}
      button.btn-menu-item(v-if="snapshot.canManageAlbums" type="button" role="menuitem" data-testid="album-create" @click="editAlbum()") {{ t('Stories.Albums.CreateAlbum') }}
      button.btn-menu-item(v-if="!snapshot.isArchive" type="button" role="menuitem" data-testid="my-stories-open-archive" @click="openArchive") {{ t('MyStories.ShowArchive') }}
      button.btn-menu-item(type="button" role="menuitem" data-testid="my-stories-select" @click="selectAll") {{ t('Message.Context.Select') }}
  .my-stories-selection(v-else role="toolbar" :aria-label="t('StoriesCount', [snapshot.selectedCount])")
    Button.btn-icon(
      variant="subtle"
      icon="close"
      icon-only
      test-id="my-stories-clear-selection"
      :aria-label="t('Message.Context.Selection.Clear')"
      @click="controller.clearSelection()"
    )
    span.my-stories-selection-count(data-testid="my-stories-selected-count") {{ t('StoriesCount', [snapshot.selectedCount]) }}
    Button.btn-icon(
      v-if="snapshot.canPin && !snapshot.isArchive"
      variant="subtle"
      icon="pin"
      icon-only
      test-id="my-stories-pin"
      :disabled="snapshot.pendingAction"
      :aria-label="t('ChatList.Context.Pin')"
      @click="pinSelected"
    )
    Button.btn-icon(
      v-if="snapshot.canPin"
      variant="subtle"
      :icon="snapshot.isArchive ? 'unarchive' : 'archive'"
      icon-only
      test-id="my-stories-move"
      :disabled="snapshot.pendingAction"
      :aria-label="t(snapshot.isArchive ? 'UnarchiveStories' : 'Archive')"
      @click="moveSelected"
    )
    Button.btn-icon.danger(
      v-if="snapshot.canDelete"
      variant="danger"
      icon="delete"
      icon-only
      test-id="my-stories-delete"
      :disabled="snapshot.pendingAction"
      :aria-label="t('Delete')"
      @click="deleteSelected"
    )

div.my-stories-tab(
  data-testid="my-stories-tab"
  :data-ready="snapshot.isReady"
  :data-mode="snapshot.isArchive ? 'archive' : 'profile'"
  :aria-busy="snapshot.status === 'loading' || snapshot.loadingMore"
)
  .stories-archive-caption(v-if="snapshot.archiveCaption" data-testid="my-stories-caption") {{ t(snapshot.archiveCaption) }}
  form.album-edit(v-if="editingAlbum" @submit.prevent="saveAlbum" @keydown.esc="editingAlbum = undefined")
    TextField(
      :model-value="albumTitle" :label="t('Stories.Albums.CreatePlaceholder')" autofocus
      input-test-id="album-title" :disabled="savingAlbum" @update:model-value="albumTitle = $event"
    )
    .album-actions
      Button(v-if="editingAlbum.id !== undefined" variant="danger" :disabled="savingAlbum" @click="deleteAlbum") {{ t('Delete') }}
      Button(variant="subtle" :disabled="savingAlbum" @click="editingAlbum = undefined") {{ t('Cancel') }}
      Button(type="submit" :disabled="!albumTitle.trim() || savingAlbum" :loading="savingAlbum" test-id="album-save") {{ t('Save') }}
  .album-actions(v-else-if="snapshot.selecting && snapshot.canManageAlbums")
    span(v-if="snapshot.albums.length") {{ t('Stories.Albums.AddToAlbum') }}
    Button(variant="subtle" @click="editAlbum()") {{ t('Stories.Albums.CreateAlbum') }}
  .my-stories-state(v-if="snapshot.albumsError" role="alert") {{ t('Error.AnError') }}
  .my-stories-albums(v-if="!snapshot.isArchive && snapshot.albums.length" role="list" :aria-busy="snapshot.albumsLoading || snapshot.albumsReordering")
    .album-entry(v-for="(album, index) in snapshot.albums" :key="backend.model.story.albumId(album)")
      button.my-stories-album(
        type="button"
        role="listitem"
        draggable="true"
        :data-testid="'my-stories-album-' + backend.model.story.albumId(album)"
        :aria-label="album.title || t('StoryAlbumAll')"
        :aria-disabled="snapshot.albumsLoading || snapshot.albumsReordering"
        :disabled="savingAlbum || snapshot.albumsLoading || snapshot.albumsReordering"
        @click="openAlbum(album, $event)"
        @contextmenu.prevent="snapshot.canManageAlbums && editAlbum(album)"
        @keydown.f2.prevent="snapshot.canManageAlbums && editAlbum(album)"
        @dragstart="dragAlbum(album)"
        @dragover.prevent
        @drop.prevent="dropAlbum(album)"
        @dragend="draggedAlbumId = undefined"
        @keydown="moveAlbumWithKeyboard(album, index, $event)"
      )
        span.my-stories-album-title {{ album.title || t('StoryAlbumAll') }}
        span.my-stories-album-hint(aria-hidden="true") ↔
      Button(
        v-if="snapshot.canManageAlbums && !snapshot.selecting"
        variant="subtle" icon="edit" icon-only :aria-label="t('Stories.Albums.Rename')"
        test-id="album-manage" @click="editAlbum(album)"
      )
    span.my-stories-albums-status(v-if="snapshot.albumsReordering" role="status") {{ t('Loading') }}
  .my-stories-state(v-if="snapshot.status === 'loading'" role="status" data-testid="my-stories-loading") {{ t('Loading') }}
  .my-stories-state(v-else-if="snapshot.status === 'error'" role="alert" data-testid="my-stories-error")
    span {{ t('Error.AnError') }}
    Button.btn-primary.btn-color-primary.btn-control(variant="primary" test-id="my-stories-retry" @click="controller.retry()") {{ t('Community.Retry') }}
  .my-stories-placeholder(v-else-if="snapshot.isEmpty" data-testid="my-stories-empty")
    .sticker-container(v-if="!snapshot.isArchive" ref="animationHost")
    .caption {{ t(snapshot.isArchive ? 'ProfileStoriesArchiveHint' : 'MyStories.Subtitle') }}
    Button.btn-primary.btn-color-primary.btn-control(
      v-if="!snapshot.isArchive"
      variant="primary"
      test-id="my-stories-empty-create"
      :disabled="authoring"
      @click="createStory"
    ) {{ t(authoring ? 'Loading' : 'Story') }}
    Button.btn-primary.btn-color-primary.btn-control(
      v-if="!snapshot.isArchive"
      variant="primary"
      test-id="my-stories-empty-open-archive"
      @click="openArchive"
    ) {{ t('MyStories.ShowArchive') }}
  .search-super-content-container.search-super-content-stories(v-else)
    .stories-album-wrapper
      .stories-album-content
        .grid.my-stories-grid(ref="grid" role="grid" :aria-label="t(snapshot.isArchive ? 'ArchivedStories' : 'SavedStories')")
          button.grid-item.search-super-item.my-stories-item(
            v-for="(story, index) in snapshot.items"
            :key="story.id"
            type="button"
            role="gridcell"
            :data-testid="'my-story-' + story.id"
            :data-story-index="index"
            :data-mid="story.id"
            :aria-label="t('StoriesCount', [index + 1])"
            :aria-selected="isSelected(story.id)"
            :class="{active: isSelected(story.id)}"
            @click="activateStory(story, $event)"
            @contextmenu.prevent="controller.beginSelection(story.id)"
            @keydown="storyKeydown(story, index, $event)"
          )
            img.grid-item-media(v-if="story.previewUrl" :src="story.previewUrl" alt="")
            .my-stories-media-placeholder(v-else aria-hidden="true")
            Icon.grid-item-pin.tgico-pin(v-if="story.pinnedIndex !== undefined" name="pin")
            Icon.my-stories-check.tgico-check(v-if="isSelected(story.id)" name="check")
    Button.my-stories-load-more.btn-primary.btn-color-primary.btn-control(
      v-if="snapshot.hasMore"
      variant="primary"
      test-id="my-stories-load-more"
      :disabled="snapshot.loadingMore"
      @click="controller.loadMore()"
    ) {{ t(snapshot.loadingMore ? 'Loading' : 'More') }}
</template>

<style scoped>
.my-stories-tab,
.search-super-content-stories {
  min-height: calc(var(--100vh-inset) - var(--ds-space-14));
}

.my-stories-header-actions,
.my-stories-selection {
  display: flex;
  align-items: center;
  margin-inline-start: auto;
}

.my-stories-selection-count {
  min-width: var(--ds-size-80);
  text-align: center;
  font-weight: var(--ds-weight-medium);
}

.album-edit { padding: var(--ds-space-3); }
.album-entry,
.album-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-2);
  padding-inline: var(--ds-space-3);
}

.my-stories-albums {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ds-space-2);
  overflow: hidden;
  padding: var(--ds-space-3);
}

.my-stories-album {
  flex: 0 0 auto;
  padding: var(--ds-space-2) var(--ds-space-3);
  border: 0;
  border-radius: var(--ds-radius-xl);
  color: var(--primary-color);
  background: var(--surface-color);
  cursor: pointer;
}

.my-stories-album-hint {
  margin-inline-start: var(--ds-space-1-5);
  opacity: var(--ds-opacity-half);
}

.my-stories-albums-status {
  align-self: center;
  color: var(--secondary-text-color);
  font-size: var(--ds-text-base);
}

.my-stories-album:disabled {
  cursor: default;
  opacity: var(--ds-opacity-medium);
}

.my-stories-state,
.my-stories-placeholder {
  min-height: calc(var(--100vh-inset) - var(--ds-size-96));
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--ds-space-4);
  padding: var(--ds-space-8);
  text-align: center;
}

.my-stories-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--ds-space-1);
  padding: var(--ds-space-1);
}

.my-stories-item {
  appearance: none;
  border: 0;
  height: auto;
  padding: 0;
  background: var(--surface-color);
  aspect-ratio: 3 / 4;
  height: auto;
  padding-bottom: 0;
  position: relative;
  cursor: pointer;
  overflow: hidden;
}

.grid-item-media,
.my-stories-media-placeholder {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
  background: var(--light-secondary-text-color);
}

.my-stories-check,
.grid-item-pin {
  position: absolute;
  z-index: 2;
  color: var(--ds-color-white);
  border-radius: var(--ds-radius-round);
  background: var(--primary-color);
  padding: var(--ds-space-1);
}

.my-stories-check {
  top: var(--ds-space-1-5);
  inset-inline-end: var(--ds-space-1-5);
}

.grid-item-pin {
  bottom: var(--ds-space-1-5);
  inset-inline-start: var(--ds-space-1-5);
}

.my-stories-load-more {
  display: block;
  margin: var(--ds-space-4) auto;
}
</style>
