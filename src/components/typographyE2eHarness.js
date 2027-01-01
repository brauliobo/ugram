const MULTILINGUAL_TEXT = 'Configurações em Português · العربية · 日本語 · 😀';

function element(tag, className, text, testId) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  if(testId) node.dataset.testid = testId;
  return node;
}

function makeRow() {
  const row = element('article', 'row chatlist-chat', '', 'typography-chat-row');
  const content = element('div', 'row-row', '');
  const titleLine = element('div', 'row-title-row', '');
  const title = element('span', 'row-title', 'Comunidade Internacional 😀', 'typography-row-title');
  const date = element('span', 'dialog-title-details', '17:22', 'typography-row-date');
  const preview = element('div', 'row-subtitle', MULTILINGUAL_TEXT, 'typography-row-preview');
  const badge = element('span', 'badge unread', '28', 'typography-row-badge');
  titleLine.append(title, date);
  content.append(titleLine, preview, badge);
  row.append(content);
  Object.assign(row.style, {minHeight: '72px', padding: '8px'});
  Object.assign(content.style, {display: 'grid', minWidth: '0', width: '100%'});
  Object.assign(titleLine.style, {display: 'flex', gap: '8px', minWidth: '0'});
  Object.assign(title.style, {minWidth: '0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'});
  Object.assign(date.style, {flex: '0 0 auto'});
  return row;
}

function makeMessage() {
  const bubble = element('article', 'bubble is-in forwarded is-group-first is-group-last', '', 'typography-message-bubble');
  const wrapper = element('div', 'bubble-content-wrapper', '');
  const content = element('div', 'bubble-content', '');
  const sender = element('div', 'bubble-name-forwarded forwarded-header', 'Forwarded from Alice 😀', 'typography-forwarded');
  const reply = element('div', 'reply quote-like', '');
  const replyTitle = element('div', 'reply-title', 'Resposta', 'typography-reply-title');
  const replySubtitle = element('div', 'reply-subtitle', 'Texto citado em Português · العربية', 'typography-reply');
  const message = element('div', 'message', MULTILINGUAL_TEXT.repeat(2), 'typography-message');
  const webpage = element('div', 'webpage', '');
  const website = element('div', 'webpage-name', 'telegram.org', 'typography-webpage-name');
  const webpageText = element('div', 'webpage-text', 'Uma prévia de página legível com 日本語', 'typography-webpage-text');
  const attachment = element('div', 'attachment document-wrapper', '');
  const documentNode = element('div', 'document', '');
  const documentName = element('div', 'document-name', 'arquivo.pdf', 'typography-document-title');
  const documentSize = element('div', 'document-size', '2.6 MB', 'typography-document-meta');
  const audio = element('div', 'audio', '');
  const audioTitle = element('div', 'audio-title', 'Mensagem de voz', 'typography-audio-title');
  const audioSubtitle = element('div', 'audio-subtitle', '6:26 · Artista', 'typography-audio-meta');
  const time = element('span', 'time', '17:22', 'typography-message-time');
  reply.append(replyTitle, replySubtitle);
  webpage.append(website, webpageText);
  documentNode.append(documentName, documentSize);
  Object.assign(attachment.style, {maxWidth: '100%', width: '320px'});
  Object.assign(documentNode.style, {maxWidth: '100%', width: '320px'});
  Object.assign(documentName.style, {maxWidth: '100%', width: '100%'});
  Object.assign(documentSize.style, {maxWidth: '100%', width: '100%'});
  attachment.append(documentNode);
  audio.append(audioTitle, audioSubtitle);
  content.append(sender, reply, message, webpage, attachment, audio, time);
  wrapper.append(content);
  bubble.append(wrapper);
  Object.assign(bubble.style, {margin: '0', maxWidth: 'min(100%, 540px)', width: '100%'});
  Object.assign(wrapper.style, {maxWidth: '100%', width: '100%'});
  return bubble;
}

function makeSettings() {
  const section = element('section', 'sidebar-left-section', '', 'typography-settings');
  const label = element('div', 'sidebar-left-section-name', 'Privacidade e Segurança', 'typography-settings-label');
  const caption = element('div', 'sidebar-left-section-caption', MULTILINGUAL_TEXT, 'typography-settings-caption');
  const row = element('button', 'row row-clickable', '', 'typography-touch-target');
  row.type = 'button';
  row.append(element('span', 'row-title', 'Notificações e Sons'));
  Object.assign(row.style, {minHeight: '44px', width: '100%'});
  section.append(label, caption, row);
  return section;
}

function makePopup() {
  const popup = element('section', 'popup active', '', 'typography-popup');
  Object.assign(popup.style, {
    background: 'transparent',
    display: 'block',
    inset: 'auto',
    opacity: '1',
    overflow: 'visible',
    padding: '0',
    position: 'relative',
    visibility: 'visible'
  });
  popup.append(
    element('h2', 'popup-title', 'Detalhes do perfil', 'typography-popup-title'),
    element('p', 'popup-description', MULTILINGUAL_TEXT, 'typography-popup-body')
  );
  return popup;
}

export function mountTypographyE2E() {
  document.documentElement.style.removeProperty('font-size');
  const root = element('main', 'typography-e2e', '', 'typography-e2e');
  root.style.setProperty('--messages-text-size', 'var(--type-message-size)');
  Object.assign(root.style, {
    background: 'var(--background-color)',
    boxSizing: 'border-box',
    color: 'var(--primary-text-color)',
    display: 'grid',
    gap: '12px',
    inset: '0',
    maxWidth: '100vw',
    overflow: 'auto',
    padding: '12px',
    position: 'fixed',
    zIndex: '10000'
  });

  const folder = element('div', 'folders-sidebar__folder-item', 'Saúde', 'typography-folder-label');
  folder.append(element('span', 'folders-sidebar__folder-item-badge', '44', 'typography-folder-badge'));
  const sidebarHeader = element('header', 'sidebar-header', '', 'typography-sidebar-header');
  sidebarHeader.append(element('h1', 'sidebar-header__title', 'Conversas', 'typography-heading'));
  const search = element('div', 'input-search', '');
  const searchInput = element('input', 'input-search-input', '', 'typography-search');
  searchInput.placeholder = 'Search';
  search.append(searchInput);
  const topbar = element('header', 'topbar', '', 'typography-topbar');
  topbar.style.position = 'relative';
  topbar.append(element('div', 'user-title', 'Indústria da Saúde', 'typography-topbar-title'));
  const profile = element('section', 'profile-content', '');
  profile.append(
    element('div', 'profile-name', 'Sandra Oliveira', 'typography-profile-name'),
    element('div', 'profile-subtitle', 'last seen recently', 'typography-profile-status')
  );
  const composer = element('div', 'input-message-input', 'Escreva uma mensagem…', 'typography-composer');
  composer.setAttribute('contenteditable', 'true');

  root.append(folder, sidebarHeader, search, makeRow(), topbar, makeMessage(), composer, makeSettings(), profile, makePopup());
  document.body.append(root);

  window.__typographyE2E = {
    destroy() {
      document.documentElement.style.removeProperty('font-size');
      document.body.style.removeProperty('zoom');
      root.remove();
      delete window.__typographyE2E;
    },
    setMessageSize(size) {
      root.style.setProperty('--messages-text-size', `${size}px`);
    },
    setTextScale(scale) {
      document.documentElement.style.fontSize = `${16 * scale}px`;
    },
    setZoom(scale) {
      document.body.style.zoom = `${scale}`;
    }
  };
  return window.__typographyE2E;
}
