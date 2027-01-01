import backend, {BACKEND_EVENTS} from '@backend';
import {getDialog} from '@stores/dialogs';
import {foldersSource} from '@stores/folders';
import '@lib/appDialogsManager/folderTags.scss';

export function observeFolderTags(manager, enabled, middleware) {
  let tags = [];

  function render(dom, dialog, activeId) {
    let child = dom.titleSpan.nextElementSibling;
    for(let i = 0; i < tags.length; i++) {
      const tag = tags[i];
      if(tag.id === activeId || backend.model.dialog.getIndex(dialog, tag.key) === undefined) continue;
      if(child?.folderTag === tag) {
        child = child.nextElementSibling;
      } else {
        const badge = tag.template.cloneNode(true);
        badge.folderTag = tag;
        dom.titleSpanContainer.insertBefore(badge, child);
      }
    }
    while(child?.folderTag) {
      const next = child.nextElementSibling;
      child.remove();
      child = next;
    }
  }

  function refresh() {
    const {folderItems, isPremium} = foldersSource.getSnapshot();
    const next = enabled && isPremium ? folderItems.filter(({filter}) => filter.color !== undefined) : [];
    if(next.length === tags.length && next.every(({filter}, i) => tags[i].filter === filter)) return;
    tags = next.map(({filter}) => {
      const template = document.createElement('span');
      template.className = 'dialog-folder-tag';
      template.textContent = filter.title.text;
      template.style.setProperty('--tag-rgb', 'var(--peer-' + filter.color + '-color-rgb)');
      return {filter, id: filter.id, key: backend.model.dialog.getIndexKey(filter.id), template};
    });
    manager.folderTags = tags.length ? {render} : undefined;
    for(const list of Object.values(manager.xds)) {
      if(!list.sortedList) continue;
      for(const [peerId, element] of list.sortedList.getAllDialogElementsMap()) {
        render(element.dom, getDialog(peerId), element.filterId);
      }
    }
  }

  middleware.onClean(foldersSource.subscribe(refresh));
  middleware.onClean(backend.events.on(BACKEND_EVENTS.FOLDER_TAGS, (value) => {
    enabled = value;
    refresh();
  }));
  refresh();
}
