import mediaSizes from '@helpers/mediaSizes';
import {setAttachmentLayoutWidth} from '@helpers/setAttachmentSize';
import {calculateMessageGeometry, getMessageGeometryCssVariables, getMessageGeometryScreen} from '@/ugram/ux/messageGeometry';

const LONG_TEXT = 'A long Telegram message should use the readable native-sized bubble while keeping the full history row available for left and right alignment. '.repeat(5);

function makeContent({attachmentWidth, classes = [], text = LONG_TEXT}) {
  const bubble = document.createElement('article');
  bubble.classList.add('bubble', 'is-group-first', 'is-group-last', ...classes);
  const wrapper = document.createElement('div');
  wrapper.className = 'bubble-content-wrapper';
  const content = document.createElement('div');
  content.className = 'bubble-content';

  if(classes.includes('forwarded')) {
    const forwarded = document.createElement('div');
    forwarded.className = 'name forwarded-header';
    forwarded.textContent = 'Forwarded from Telegram Desktop';
    content.append(forwarded);
  }

  if(classes.includes('is-reply')) {
    const reply = document.createElement('div');
    reply.className = 'reply';
    reply.textContent = 'Reply to a message with enough context to remain readable';
    content.append(reply);
  }

  if(attachmentWidth) {
    const attachment = document.createElement('div');
    attachment.className = 'attachment media-photo';
    attachment.style.width = `${attachmentWidth}px`;
    attachment.style.height = '320px';
    attachment.dataset.testid = 'message-attachment';
    content.append(attachment);
    setAttachmentLayoutWidth(wrapper, attachment);
  }

  if(text) {
    const message = document.createElement('div');
    message.className = 'message';
    message.textContent = text;
    content.append(message);
  }

  const reactions = document.createElement('div');
  reactions.className = 'reactions-like-block';
  reactions.dataset.testid = 'message-reactions';
  reactions.textContent = '👍 4';
  content.append(reactions);
  wrapper.append(content);
  bubble.append(wrapper);
  return bubble;
}

export function mountMessageGeometryE2E() {
  const root = document.createElement('section');
  root.className = 'chat message-geometry-e2e';
  root.dataset.testid = 'message-geometry-e2e';
  Object.assign(root.style, {
    background: 'var(--background-color)',
    bottom: '0',
    left: 'auto',
    position: 'fixed',
    right: '0',
    top: '0',
    width: '100vw',
    zIndex: '10000'
  });

  const viewport = document.createElement('div');
  viewport.className = 'bubbles-viewport';
  const bubbles = document.createElement('div');
  bubbles.className = 'bubbles';
  const inner = document.createElement('div');
  inner.className = 'bubbles-inner is-chat with-message-avatars';
  inner.dataset.testid = 'message-lane';

  const incoming = makeContent({classes: ['is-in'], text: LONG_TEXT});
  incoming.dataset.testid = 'incoming-long';
  const outgoing = makeContent({classes: ['is-out'], text: LONG_TEXT});
  outgoing.dataset.testid = 'outgoing-long';
  const bare = makeContent({attachmentWidth: 180, classes: ['is-in', 'photo', 'is-message-empty', 'just-media'], text: ''});
  bare.dataset.testid = 'portrait-bare';
  const captioned = makeContent({attachmentWidth: 180, classes: ['is-in', 'photo'], text: LONG_TEXT});
  captioned.dataset.testid = 'portrait-captioned';
  const forwarded = makeContent({attachmentWidth: 180, classes: ['is-out', 'photo', 'forwarded'], text: LONG_TEXT});
  forwarded.dataset.testid = 'forwarded-media';
  const replied = makeContent({attachmentWidth: 180, classes: ['is-in', 'photo', 'is-reply'], text: LONG_TEXT});
  replied.dataset.testid = 'replied-media';
  const service = makeContent({classes: ['service'], text: 'Today'});
  service.dataset.testid = 'service-message';
  const avatar = document.createElement('div');
  avatar.className = 'user-avatar';
  avatar.dataset.testid = 'incoming-avatar';
  avatar.textContent = 'T';
  avatar.style.height = '40px';
  avatar.style.insetInlineStart = '0';
  avatar.style.position = 'absolute';
  avatar.style.width = '40px';
  incoming.prepend(avatar);
  const share = document.createElement('button');
  share.className = 'bubble-beside-button';
  share.dataset.testid = 'outgoing-share';
  share.textContent = '↗';
  outgoing.append(share);

  inner.append(incoming, outgoing, bare, captioned, forwarded, replied, service);
  bubbles.append(inner);
  viewport.append(bubbles);
  root.append(viewport);
  document.body.append(root);

  let messageTextSize = 16;
  const refresh = () => {
    const screen = getMessageGeometryScreen(window.innerWidth);
    const geometry = calculateMessageGeometry({
      paneWidth: window.innerWidth,
      screen,
      messageTextSize
    });
    root.dataset.messageGeometryScreen = screen;
    Object.entries(getMessageGeometryCssVariables(geometry)).forEach(([name, value]) => root.style.setProperty(name, value));
  };
  window.addEventListener('resize', refresh);
  refresh();

  window.__messageGeometryE2E = {
    refresh,
    setMessageTextSize(value) {
      messageTextSize = value;
      document.documentElement.style.setProperty('--messages-text-size', `${value}px`);
      mediaSizes.setMessageTextSize(value);
      refresh();
    },
    destroy() {
      window.removeEventListener('resize', refresh);
      root.remove();
      delete window.__messageGeometryE2E;
    }
  };

  return window.__messageGeometryE2E;
}
