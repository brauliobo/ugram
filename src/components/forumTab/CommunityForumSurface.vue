<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createI18nAdapter, createAdapterLifecycle} from '@/vue/adapters';
import ActionMenu from '@/vue/common/buttons/ActionMenu.vue';
import Button from '@/vue/common/buttons/Button.vue';
import Row from '@/vue/common/layout/Row.vue';
import SectionHeader from '@/vue/common/layout/SectionHeader.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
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
const loadError = ref(false);
const model = createCommunityForumModel({
  communityId: props.communityId,
  managers: props.managers,
  lifecycle
});

const hasAnySections = computed(() => (
  snapshot.value.sections.joined.length ||
  snapshot.value.sections.viewable.length ||
  snapshot.value.sections.requestable.length ||
  snapshot.value.sections.hidden.length
));

const moreMenuItems = computed(() => [
  {
    key: 'edit',
    label: t('Edit'),
    testId: 'community-forum-edit'
  },
  {
    key: 'mute',
    label: t(props.isMuted() ? 'ChatList.Context.Unmute' : 'ChatList.Context.Mute'),
    testId: 'community-forum-mute'
  },
  {
    key: 'collapse',
    label: t(snapshot.value.collapsed ? 'ChatList.Context.Uncollapse' : 'ChatList.Context.Collapse'),
    testId: 'community-forum-collapse'
  }
]);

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

function onMoreMenuSelect(item) {
  menuOpen.value = false;
  if(item.key === 'edit') props.openEdit();
  else if(item.key === 'mute') toggleMute();
  else if(item.key === 'collapse') model.toggleCollapsed();
}

i18n.subscribe(() => languageVersion.value++, lifecycle);
onMounted(() => {
  lifecycle.onDispose(model.subscribe((next) => {
    snapshot.value = next;
    if(next.loaded) loadError.value = false;
    if(next.closing) props.close();
  }));
  void model.start().catch((error) => {
    loadError.value = true;
    console.error('community forum load error', error);
  });
});
onBeforeUnmount(() => {
  model.dispose();
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.community-forum-surface(data-testid="community-forum-surface" :data-ready="snapshot.loaded ? 'true' : 'false'")
  .community-forum-toolbar(role="toolbar" :aria-label="t('More')")
    Button.btn-primary.btn-transparent(variant="ghost" size="sm" test-id="community-forum-add-chat" @click="props.openAddChat") {{ t('Community.AddChat') }}
    Button.btn-primary.btn-transparent(v-if="snapshot.pendingCount" variant="ghost" size="sm" test-id="community-forum-pending" data-testid="community-forum-pending" @click="props.openPendingRequests") {{ t('Community.PendingRequests') }}
    .community-forum-more
      Button.btn-icon(variant="subtle" size="sm" icon="more" icon-only test-id="community-forum-more" :aria-expanded="menuOpen" :aria-label="t('More')" @click.stop="toggleMenu")
      ActionMenu(
        :open="menuOpen"
        :items="moreMenuItems"
        align="end"
        position="bottom"
        test-id="community-forum-menu"
        @select="onMoreMenuSelect"
        @close="menuOpen = false"
      )

  StateBlock(v-if="loadError && !snapshot.loaded" kind="error" :message="t('Error.AnError')" test-id="community-forum-error")
  StateBlock(v-else-if="!snapshot.loaded" kind="loading" :message="t('Loading')" test-id="community-forum-loading")
  StateBlock(v-else-if="!hasAnySections" kind="empty" :message="t('NothingFound')" test-id="community-forum-empty")
  template(v-else v-for="kind in ['joined', 'viewable', 'requestable', 'hidden']" :key="kind")
    section.community-forum-section(v-if="snapshot.sections[kind].length" :data-section="kind")
      SectionHeader(variant="muted" uppercase :title="sectionTitle(kind)")
      .community-forum-list(role="list")
        Row.community-forum-item(
          v-for="item in snapshot.sections[kind]"
          :key="String(item.peerId)"
          clickable
          compact
          single-line
          role="listitem"
          :title="item.title"
          :subtitle="item.subtitle"
          :value="item.action === 'join' ? t('Join') : undefined"
          :data-peer-id="item.peerId"
          :data-action="item.action"
          @click="open(item)"
        )
          template(#leading="")
            CommunityAvatar(:peer-id="item.peerId" :title="item.title" :size="48" :middleware="props.middleware")
</template>

<style scoped>
.community-forum-surface { padding: var(--ds-space-2) 0 var(--ds-space-8); }
.community-forum-toolbar { display: flex; gap: var(--ds-space-2); align-items: center; padding: var(--ds-space-2) var(--ds-space-4); position: sticky; top: 0; z-index: 2; background: var(--surface-color, var(--ds-viewer-surface-alt)); }
.community-forum-toolbar .btn-primary { flex: 1; min-width: 0; }
.community-forum-more { position: relative; flex: 0 0 auto; }
.community-forum-list { display: grid; gap: var(--ds-space-1); padding: 0 var(--ds-space-2); }
</style>
