import updateColumnWidths, {setFoldersSidebarShown} from '@helpers/updateColumnWidths';

function element(tag, className, testId) {
  const node = document.createElement(tag);
  node.className = className;
  if(testId) node.dataset.testid = testId;
  return node;
}

export function mountShellE2eHarness() {
  const root = element('div', 'ugram-shell-e2e-root', 'shell-root');
  const frame = element('div', 'ugram-shell-frame', 'shell-frame');
  const folders = element('aside', 'folders-sidebar ugram-shell-pane ugram-shell-folders-pane', 'folders-pane');
  const list = element('aside', 'ugram-shell-pane ugram-shell-list-pane', 'list-pane');
  const detail = element('main', 'ugram-shell-pane ugram-shell-detail-pane', 'detail-pane');
  const right = element('aside', 'ugram-shell-pane ugram-shell-right-pane', 'right-pane');

  const header = element('header', 'sidebar-header main-search-sidebar-header', 'list-header');
  const search = element('div', 'input-search', 'list-search');
  const input = element('input', 'input-search-input');
  input.type = 'search';
  input.setAttribute('aria-label', 'Search');
  search.append(input);
  const trailing = element('button', 'btn-icon sidebar-emoji-status sidebar-header__avatar', 'search-trailing-action');
  trailing.type = 'button';
  trailing.setAttribute('aria-label', 'Profile and store');
  trailing.append(element('span', 'sidebar-emoji-status-emoji', 'search-trailing-avatar'));
  header.append(search, trailing);
  list.append(header, element('nav', 'ugram-sidebar-bottom-bar', 'bottom-bar'));

  const topbar = element('header', 'topbar', 'detail-topbar');
  const plates = element('section', 'topbar-floating-plates', 'detail-plates');
  plates.append(element('div', 'pinned-container'));
  const composer = element('footer', 'chat-input-main', 'detail-composer');
  composer.append(element('div', 'chat-input-wrapper'));
  const badgeRow = element('div', 'shell-badge-row');
  const mention = element('span', 'badge badge-20 mention mention-badge', 'mention-badge');
  const mentionLabel = element('span', 'badge__label badge__label--mention', 'mention-label');
  mentionLabel.textContent = '@';
  mention.append(mentionLabel);
  const numeric = element('span', 'badge badge-20 badge-primary', 'numeric-badge');
  const numericLabel = element('span', 'badge__label', 'numeric-label');
  numericLabel.textContent = '15';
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
