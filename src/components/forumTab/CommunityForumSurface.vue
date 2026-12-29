<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createI18nAdapter, createAdapterLifecycle} from '@/vue/adapters';
import CommunityAvatar from '@components/vueTabs/CommunityAvatar.vue';
import {createCommunityForumModel} from '@components/forumTab/communityForumModel';

const props = defineProps({
  communityId: {type: Number, required: true},
  managers: {type: Object, required: true},
  middleware: {type: [Function, Object], required: true},
  openLinkedChat: {type: Function, required: true},
  openPendingRequests: {type: Function, required: true},
  openAddChat: {type: Function, required: true},
  openEdit: {type: Function, required: true},
  openMute: {type: Function, required: true},
  unmute: {type: Function, required: true},
  isMuted: {type: Function, required: true},
  close: {type: Function, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = ref({sections: {joined: [], viewable: [], requestable: [], hidden: []}, loaded: false});
const menuOpen = ref(false);
const model = createCommunityForumModel({
  communityId: props.communityId,
  managers: props.managers,
  lifecycle
});

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function sectionTitle(kind) {
  return t({
    joined: 'Community.ChatsJoined',
    viewable: 'Community.ChatsVisible',
    requestable: 'Community.ChatsRequestable',
    hidden: 'Community.ChatsHidden'
  }[kind]);
}

function open(item) {
  menuOpen.value = false;
  void props.openLinkedChat({
    peerId: item.peerId,
    kind: item.kind,
    visible: item.entry.visible,
    communityId: props.communityId
  });
}

function toggleMenu() {
  menuOpen.value = !menuOpen.value;
}

function toggleMute() {
  menuOpen.value = false;
  if(props.isMuted()) props.unmute();
  else props.openMute();
}

i18n.subscribe(() => languageVersion.value++, lifecycle);
onMounted(() => {
  lifecycle.onDispose(model.subscribe((next) => {
    snapshot.value = next;
    if(next.closing) props.close();
  }));
  void model.start().catch((error) => console.error('community forum load error', error));
});
onBeforeUnmount(() => {
  model.dispose();
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.community-forum-surface(data-testid="community-forum-surface" :data-ready="snapshot.loaded ? 'true' : 'false'")
  .community-forum-toolbar(role="toolbar" :aria-label="t('More')")
    button.btn-primary.btn-transparent(type="button" data-testid="community-forum-add-chat" @click="props.openAddChat") {{ t('Community.AddChat') }}
    button.btn-primary.btn-transparent(v-if="snapshot.pendingCount" type="button" data-testid="community-forum-pending" @click="props.openPendingRequests") {{ t('Community.PendingRequests') }}
    button.btn-icon(type="button" data-testid="community-forum-more" :aria-expanded="menuOpen" :aria-label="t('More')" @click="toggleMenu")
      span.tgico.tgico-more {{ t('More') }}
    .btn-menu.bottom-left.active(v-if="menuOpen" role="menu" data-testid="community-forum-menu")
      button.btn-menu-item(type="button" role="menuitem" data-testid="community-forum-edit" @click="menuOpen = false; props.openEdit()") {{ t('Edit') }}
      button.btn-menu-item(type="button" role="menuitem" data-testid="community-forum-mute" @click="toggleMute") {{ t(props.isMuted() ? 'ChatList.Context.Unmute' : 'ChatList.Context.Mute') }}
      button.btn-menu-item(type="button" role="menuitem" data-testid="community-forum-collapse" @click="menuOpen = false; model.toggleCollapsed()") {{ t(snapshot.collapsed ? 'ChatList.Context.Uncollapse' : 'ChatList.Context.Collapse') }}

  .community-forum-state(v-if="!snapshot.loaded" role="status" data-testid="community-forum-loading") {{ t('Loading') }}
  .community-forum-state(v-else-if="!snapshot.sections.joined.length && !snapshot.sections.viewable.length && !snapshot.sections.requestable.length && !snapshot.sections.hidden.length" data-testid="community-forum-empty") {{ t('NothingFound') }}
  template(v-else v-for="kind in ['joined', 'viewable', 'requestable', 'hidden']" :key="kind")
    section.community-forum-section(v-if="snapshot.sections[kind].length" :data-section="kind")
      h3.community-forum-section-title {{ sectionTitle(kind) }}
      .community-forum-list(role="list")
        button.community-forum-item(
          v-for="item in snapshot.sections[kind]"
          :key="String(item.peerId)"
          type="button"
          role="listitem"
          :data-peer-id="item.peerId"
          :data-action="item.action"
          @click="open(item)"
        )
          CommunityAvatar(:peer-id="item.peerId" :title="item.title" :size="48" :middleware="props.middleware")
          span.community-forum-item-copy
            strong {{ item.title }}
            small {{ item.subtitle }}
          span.community-forum-item-action(v-if="item.action === 'join'") {{ t('Join') }}
</template>

<style scoped>
.community-forum-surface { padding: var(--ds-space-2) 0 var(--ds-space-8); }
.community-forum-toolbar { display: flex; gap: var(--ds-space-2); align-items: center; padding: var(--ds-space-2) var(--ds-space-4); position: sticky; top: 0; z-index: 2; background: var(--surface-color, var(--ds-viewer-surface-alt)); }
.community-forum-toolbar .btn-primary { flex: 1; min-width: 0; }
.community-forum-toolbar .btn-menu { right: var(--ds-space-4); top: var(--ds-space-12); }
.community-forum-section-title { padding: var(--ds-space-3) var(--ds-space-4) var(--ds-space-1-5); margin: 0; font-size: var(--ds-text-base); font-weight: var(--ds-weight-semibold); text-transform: uppercase; color: var(--secondary-text-color); }
.community-forum-list { display: grid; gap: var(--ds-space-1); padding: 0 var(--ds-space-2); }
.community-forum-item { display: flex; align-items: center; gap: var(--ds-space-3); width: 100%; padding: var(--ds-space-2); border: 0; border-radius: var(--ds-radius-md-lg); color: inherit; background: transparent; text-align: start; cursor: pointer; }
.community-forum-item:hover, .community-forum-item:focus-visible { background: var(--hover-color); outline: none; }
.community-forum-item-copy { display: grid; gap: var(--ds-space-0-5); min-width: 0; flex: 1; }
.community-forum-item-copy strong, .community-forum-item-copy small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.community-forum-item-copy small { color: var(--secondary-text-color); }
.community-forum-item-action { color: var(--primary-color); font-weight: var(--ds-weight-semibold); }
.community-forum-state { padding: var(--ds-space-8) var(--ds-space-4); text-align: center; color: var(--secondary-text-color); }
</style>
