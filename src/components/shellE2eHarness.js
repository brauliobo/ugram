import updateColumnWidths, {setFoldersSidebarShown} from '@helpers/updateColumnWidths';
import {createIdentityGlyph} from '@helpers/identityGeometry';

function element(tag, className, testId) {
  const node = document.createElement(tag);
  node.className = className;
  if(testId) node.dataset.testid = testId;
  return node;
}

export function mountShellE2eHarness(options = {}) {
  const legacyMarkup = options.legacyMarkup === true;
  const root = element('div', 'ugram-shell-e2e-root', 'shell-root');
  const frame = element('div', legacyMarkup ? 'tabs-container' : 'ugram-shell-frame', 'shell-frame');
  const folders = element('aside', legacyMarkup ? 'folders-sidebar' : 'folders-sidebar ugram-shell-pane ugram-shell-folders-pane', 'folders-pane');
  const list = element('aside', legacyMarkup ? 'tabs-tab chatlist-container sidebar sidebar-left main-column sidebar-left-common' : 'ugram-shell-pane ugram-shell-list-pane', 'list-pane');
  const detail = element('main', legacyMarkup ? 'tabs-tab main-column' : 'ugram-shell-pane ugram-shell-detail-pane', 'detail-pane');
  const right = element('aside', legacyMarkup ? 'tabs-tab sidebar sidebar-right main-column' : 'ugram-shell-pane ugram-shell-right-pane', 'right-pane');
  frame.style.height = '100%';
  frame.style.width = '100%';
  if(legacyMarkup) {
    frame.id = 'main-columns';
    folders.id = 'folders-sidebar';
    list.id = 'column-left';
    detail.id = 'column-center';
    right.id = 'column-right';
    list.style.display = 'flex';
    detail.style.display = 'flex';
    right.style.display = 'flex';
  }

  for(const [testId, label, glyph] of [['folder-item-sample', 'All Chats', 'A'], ['folder-item-secondary', 'Pv', 'P'], ['folder-item-tertiary', 'Bots', 'B']]) {
    const folderItem = element('div', 'folders-sidebar__folder-item', testId);
    const folderActivation = element('button', 'folders-sidebar__folder-activation');
    folderActivation.type = 'button';
    folderActivation.setAttribute('aria-label', label);
    const folderIcon = element('span', 'folders-sidebar__folder-item-icon tgico');
    folderIcon.textContent = glyph;
    const folderName = element('span', 'folders-sidebar__folder-item-name');
    folderName.textContent = label;
    folderActivation.append(folderIcon, folderName);
    folderItem.append(folderActivation);
    folders.append(folderItem);
  }

  const header = element('header', 'sidebar-header main-search-sidebar-header', 'list-header');
  const search = element('div', 'input-search', 'list-search');
  const input = element('input', 'input-search-input');
  input.type = 'search';
  input.setAttribute('aria-label', 'Search');
  search.append(input);
  const trailing = element('button', 'btn-icon sidebar-emoji-status sidebar-header__avatar identity-circle', 'search-trailing-action');
  trailing.type = 'button';
  trailing.setAttribute('aria-label', 'Profile and store');
  trailing.append(element('span', 'sidebar-emoji-status-emoji identity-circle__content', 'search-trailing-avatar'));
  header.append(search, trailing);
  list.append(header, element('nav', 'ugram-sidebar-bottom-bar', 'bottom-bar'));

  const topbar = element('header', 'topbar', 'detail-topbar');
  const plates = element('section', 'topbar-floating-plates', 'detail-plates');
  plates.append(element('div', 'pinned-container'));
  const composer = element('footer', 'chat-input-main', 'detail-composer');
  composer.append(element('div', 'chat-input-wrapper'));
  const badgeRow = element('div', 'shell-badge-row');
  const mention = element('span', 'badge identity-circle badge-20 mention mention-badge', 'mention-badge');
  const mentionLabel = createIdentityGlyph('@', true);
  mentionLabel.dataset.testid = 'mention-label';
  mention.append(mentionLabel);
  const numeric = element('span', 'badge identity-circle badge-20 badge-primary', 'numeric-badge');
  const numericLabel = createIdentityGlyph('15');
  numericLabel.dataset.testid = 'numeric-label';
  numeric.append(numericLabel);
  badgeRow.append(mention, numeric);
  detail.append(topbar, plates, badgeRow, composer);

  frame.append(folders, list, detail, right);
  root.append(frame);
  document.body.append(root);
  document.body.classList.add('has-folders-sidebar');
  setFoldersSidebarShown(true);
  updateColumnWidths();

  const onResize = () => updateColumnWidths();
  window.addEventListener('resize', onResize);

  window.__shellE2E = {
    destroy() {
      window.removeEventListener('resize', onResize);
      setFoldersSidebarShown(false);
      document.body.classList.remove('has-folders-sidebar');
      root.remove();
      delete window.__shellE2E;
    },
    setListOpen(value) {
      frame.classList.toggle('is-list-open', value);
    },
    setRightOpen(value, floats = false) {
      frame.classList.toggle('is-right-open', value);
      frame.classList.toggle('right-floating', floats);
    }
  };

  return window.__shellE2E;
}
