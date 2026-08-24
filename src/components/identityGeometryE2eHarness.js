import {createIdentityGlyph} from '@helpers/identityGeometry';

function element(tag, className, testId) {
  const node = document.createElement(tag);
  node.className = className;
  if(testId) node.dataset.testid = testId;
  return node;
}

function avatar(testId, content) {
  const node = element('div', 'avatar avatar-like identity-circle avatar-72 avatar-gradient', testId);
  node.dataset.color = 'cyan';
  node.append(content);
  return node;
}

export function mountIdentityGeometryE2eHarness() {
  const host = element('section', 'identity-geometry-e2e', 'identity-geometry-host');

  const initials = element('span', 'avatar-abbreviation identity-circle__content', 'identity-initials');
  initials.textContent = 'MB';
  host.append(avatar('identity-fallback-avatar', initials));

  const photoFallback = element('span', 'avatar-abbreviation identity-circle__content', 'identity-photo-fallback');
  photoFallback.textContent = 'MI';
  const photo = document.createElement('img');
  photo.className = 'avatar-photo identity-circle__fill';
  photo.dataset.testid = 'identity-photo';
  photo.alt = '';
  photo.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="72" height="72"%3E%3Crect width="72" height="72" fill="%230080a0"/%3E%3C/svg%3E';
  const photoAvatar = avatar('identity-photo-avatar', photoFallback);
  photoAvatar.classList.add('has-avatar-media');
  photoAvatar.append(photo);
  host.append(photoAvatar);

  const mention = element('span', 'badge identity-circle badge-20 mention', 'identity-mention-badge');
  const mentionGlyph = createIdentityGlyph('@', true);
  mentionGlyph.dataset.testid = 'identity-mention-glyph';
  mention.append(mentionGlyph);
  host.append(mention);

  for(const [testId, text] of [['identity-chat-badge', '15'], ['identity-topic-badge', '247']]) {
    const badge = element('span', 'badge identity-circle badge-20 badge-primary', testId);
    const glyph = createIdentityGlyph(text);
    glyph.dataset.testid = `${testId}-glyph`;
    badge.append(glyph);
    host.append(badge);
  }

  document.body.append(host);
  return () => host.remove();
}
