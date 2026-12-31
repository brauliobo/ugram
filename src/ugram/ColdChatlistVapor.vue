<script setup>
const props = defineProps({
  state: {type: Object, required: true},
  onSelectPeer: {type: Function, required: true},
  onSelectFolder: {type: Function, required: true}
});

function handleRowClick(row) {
  if(!row?.peerId) {
    return;
  }
  const parsed = Number(row.peerId);
  if(Number.isFinite(parsed) && parsed !== 0) {
    props.onSelectPeer(parsed);
  }
}

function handleFolderClick(folder) {
  if(folder && Number.isFinite(Number(folder.id))) {
    props.onSelectFolder(Number(folder.id));
  }
}
</script>

<template lang="pug">
.ugram-cold-sidebar(data-testid="ugram-cold-vapor-sidebar")
  .ugram-cold-header
    button.ugram-cold-burger(type="button" aria-label="Menu")
      svg(width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round")
        line(x1="4" y1="7" x2="20" y2="7")
        line(x1="4" y1="12" x2="20" y2="12")
        line(x1="4" y1="17" x2="20" y2="17")
    .ugram-cold-search(data-cold-search="1")
      svg(width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round")
        circle(cx="11" cy="11" r="7")
        line(x1="20" y1="20" x2="16.65" y2="16.65")
      span {{ props.state.searchPlaceholder }}
    .ugram-cold-logo(aria-hidden="true")
      svg(width="26" height="26" viewBox="0 0 512 512")
        rect(x="24" y="24" width="464" height="464" rx="112" fill="#090D16")
        rect(x="116" y="116" width="48" height="48" rx="12" fill="#F8FAFC")
        rect(x="116" y="174" width="48" height="48" rx="12" fill="#F8FAFC")
        rect(x="116" y="232" width="48" height="48" rx="12" fill="#F8FAFC")
        rect(x="116" y="290" width="48" height="48" rx="12" fill="#F8FAFC")
        rect(x="174" y="348" width="48" height="48" rx="12" fill="#F8FAFC")
        rect(x="232" y="348" width="48" height="48" rx="12" fill="#F8FAFC")
        rect(x="290" y="348" width="48" height="48" rx="12" fill="#F8FAFC")
        rect(x="348" y="174" width="48" height="48" rx="12" fill="#F8FAFC")
        rect(x="348" y="232" width="48" height="48" rx="12" fill="#F8FAFC")
        rect(x="348" y="290" width="48" height="48" rx="12" fill="#F8FAFC")
        rect(x="348" y="116" width="48" height="48" rx="12" fill="#10B981")
  .ugram-cold-folders(v-if="props.state.folders.length > 1")
    button.ugram-cold-folder(
      v-for="folder in props.state.folders"
      :key="folder.id"
      type="button"
      :class="{'is-active': folder.id === props.state.selectedFolderId}"
      :data-cold-folder-id="folder.id"
      @click="handleFolderClick(folder)"
    )
      span {{ folder.label }}
      span.ugram-cold-folder-badge(
        v-if="folder.unread"
        :class="{'is-muted': folder.isMuted}"
      ) {{ folder.unread }}
  .ugram-cold-list
    .ugram-cold-row(
      v-for="row in props.state.rows"
      :key="row.peerId || ('archive:' + row.title)"
      :class="{'is-archive': row.isArchive, 'is-cold-selected': String(props.state.selectedPeerId || '') === String(row.peerId)}"
      :data-cold-peer-id="row.peerId || undefined"
      @click="handleRowClick(row)"
    )
      .ugram-cold-avatar(
        :class="{'is-forum': row.isForum}"
        :data-color="row.avatarColor || undefined"
      )
        img.ugram-cold-avatar-img(
          v-if="row.avatarDataUrl"
          :src="row.avatarDataUrl"
          alt=""
        )
        svg(
          v-else-if="row.isSaved"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="currentColor"
        )
          path(d="M6 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18l-6-4-6 4V4z")
        span(v-else) {{ row.initials }}
      .ugram-cold-body
        .ugram-cold-top
          span.ugram-cold-title {{ row.title }}
          span.ugram-cold-time(v-if="row.time") {{ row.time }}
        .ugram-cold-bottom
          span.ugram-cold-subtitle {{ row.subtitle }}
          span.ugram-cold-badge(
            v-if="row.unread"
            :class="{'is-muted': row.isMuted}"
          ) {{ row.unread }}
          span.ugram-cold-pin(v-else-if="row.isPinned" aria-hidden="true")
            svg(width="14" height="14" viewBox="0 0 24 24" fill="currentColor")
              path(d="M16 3l5 5-2 2-2-1-4 4 1 4-2 2-4-4-5 5-1-1 5-5-4-4 2-2 4 1 4-4-1-2 2-2z")
  .ugram-cold-fab(aria-hidden="true")
    svg(width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round")
      path(d="M12 20h9")
      path(d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z")
.ugram-cold-detail(aria-hidden="true")
</template>
