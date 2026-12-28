import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {nextTick} from 'vue';
import {compileScript, compileTemplate, parse} from '@vue/compiler-sfc';
import {mountVueRegion, VueRegionMode} from '@/vue';
import DesktopBottomBar from '@/vue/sidebar/DesktopBottomBar.vue';
import ReplyPreview from '@/vue/chat/ReplyPreview.vue';

vi.mock('@components/wrappers/photo', () => ({default: vi.fn(async() => {})}));
vi.mock('@components/wrappers/sticker', () => ({default: vi.fn(async() => {})}));
vi.mock('@components/wrappers/video', () => ({default: vi.fn(async() => {})}));
vi.mock('@components/wrappers/mediaSpoiler', () => ({default: vi.fn(async() => document.createElement('div'))}));
vi.mock('@components/wrappers/messageForReply', () => ({default: vi.fn(async() => document.createDocumentFragment())}));
vi.mock('@lib/richTextProcessor/wrapRichText', () => ({default: (text) => document.createTextNode(text || '')}));
vi.mock('@lib/richTextProcessor/wrapEmojiText', () => ({default: (text) => document.createTextNode(text || '')}));
vi.mock('@lib/langPack', () => ({
  default: {getIsRTL: () => false},
  i18n: (key) => {
    const el = document.createElement('span');
    el.textContent = key;
    return el;
  }
}));

const {default: ReplyContainer} = await import('@components/chat/replyContainer');

const read = (file) => readFileSync(resolve(process.cwd(), file), 'utf8');

function expectPureVaporPugSfc(relativePath, id) {
  const fullPath = resolve(process.cwd(), relativePath);
  const source = readFileSync(fullPath, 'utf8');

  expect(source).toContain('<script setup vapor>');
  expect(source).toContain('<template lang="pug">');
  expect(source).not.toMatch(/\bcreate(?:Vapor)?App\b|vaporInteropPlugin/);

  const {descriptor, errors} = parse(source, {filename: fullPath});
  expect(errors).toEqual([]);
  expect(descriptor.vapor).toBe(true);
  expect(descriptor.template?.lang).toBe('pug');

  const script = compileScript(descriptor, {id, vapor: true});
  expect(script.content).toContain('__vapor: true');

  const template = compileTemplate({
    filename: fullPath,
    id,
    preprocessLang: descriptor.template.lang,
    source: descriptor.template.content,
    vapor: true
  });
  expect(template.errors).toEqual([]);
  expect(template.code).toContain('export function render');
}

describe('Wave 1D Vue 3.6 Vapor + Pug migration', () => {
  it('compiles DesktopBottomBar.vue and ReplyPreview.vue as pure Vapor Pug SFCs', () => {
    expectPureVaporPugSfc('src/vue/sidebar/DesktopBottomBar.vue', 'desktop-bottom-bar');
    expectPureVaporPugSfc('src/vue/chat/ReplyPreview.vue', 'reply-preview');

    const sidebarSource = read('src/components/sidebarLeft/index.js');
    const replySource = read('src/components/chat/replyContainer.js');

    expect(sidebarSource).toContain('mountVueRegion(');
    expect(sidebarSource).toContain('DesktopBottomBar');
    expect(sidebarSource).not.toMatch(/\bcreate(?:Vapor)?App\b|vaporInteropPlugin/);

    expect(replySource).toContain('mountVueRegion(');
    expect(replySource).toContain('ReplyPreview');
    expect(replySource).not.toMatch(/\bcreate(?:Vapor)?App\b|vaporInteropPlugin/);
  });

  it('mounts DesktopBottomBar in pure Vapor mode with navigation selection, callbacks, More anchor, and desktop presentation', async() => {
    const clicks = [];
    const host = document.createElement('div');
    document.body.append(host);

    const region = mountVueRegion({
      component: DesktopBottomBar,
      mode: VueRegionMode.PURE_VAPOR,
      target: host,
      props: {
        items: [
          {id: 'contacts', icon: 'user', label: 'Contacts', onClick: () => clicks.push('contacts')},
          {id: 'calls', icon: 'phone', label: 'Calls', onClick: () => clicks.push('calls')},
          {id: 'chats', icon: 'message', label: 'Chats', onClick: () => clicks.push('chats')},
          {id: 'settings', icon: 'settings', label: 'Settings', onClick: () => clicks.push('settings')}
        ],
        initialSelectedId: 'chats',
        moreLabel: 'More',
        desktop: true
      }
    });

    try {
      const {bottomBar, buttons, moreButton} = region.instance.getElements();
      expect(bottomBar).toBeInstanceOf(HTMLElement);
      expect(bottomBar.tagName).toBe('NAV');
      expect(bottomBar.classList.contains('ugram-sidebar-bottom-bar')).toBe(true);
      expect(bottomBar.getAttribute('aria-label')).toBe('Main navigation');
      expect(bottomBar.getAttribute('aria-hidden')).toBe('false');
      expect(bottomBar.hasAttribute('inert')).toBe(false);

      expect(Array.from(buttons.keys())).toEqual(['contacts', 'calls', 'chats', 'settings']);
      expect(buttons.get('chats').classList.contains('is-selected')).toBe(true);
      expect(buttons.get('chats').getAttribute('aria-current')).toBe('page');
      expect(buttons.get('contacts').classList.contains('is-selected')).toBe(false);
      expect(buttons.get('contacts').hasAttribute('aria-current')).toBe(false);
      expect(buttons.get('contacts').getAttribute('aria-label')).toBe('Contacts');
      expect(buttons.get('contacts').querySelector('.tgico.button-icon')).not.toBeNull();

      expect(moreButton).toBeInstanceOf(HTMLElement);
      expect(moreButton.dataset.testid).toBe('desktop-sidebar-more');
      expect(moreButton.classList.contains('ugram-sidebar-bottom-bar__button')).toBe(true);
      expect(moreButton.classList.contains('sidebar-tools-button')).toBe(true);
      expect(moreButton.getAttribute('aria-label')).toBe('More');

      buttons.get('contacts').click();
      buttons.get('calls').click();
      buttons.get('settings').click();
      expect(clicks).toEqual(['contacts', 'calls', 'settings']);

      region.instance.setSelectedId('settings');
      await nextTick();
      expect(buttons.get('settings').classList.contains('is-selected')).toBe(true);
      expect(buttons.get('settings').getAttribute('aria-current')).toBe('page');
      expect(buttons.get('chats').classList.contains('is-selected')).toBe(false);
      expect(buttons.get('chats').hasAttribute('aria-current')).toBe(false);

      region.instance.setDesktop(false);
      await nextTick();
      expect(bottomBar.getAttribute('aria-hidden')).toBe('true');
      expect(bottomBar.hasAttribute('inert')).toBe(true);
    } finally {
      region.unmount();
      host.remove();
    }
  });

  it('mounts ReplyPreview and preserves ReplyContainer DOM, fill(), and external class contracts', async() => {
    const host = document.createElement('div');
    const previewRegion = mountVueRegion({
      component: ReplyPreview,
      mode: VueRegionMode.PURE_VAPOR,
      target: host,
      props: {className: 'reply'}
    });

    try {
      const elements = previewRegion.instance.getElements();
      expect(elements.container.classList.contains('reply')).toBe(true);
      expect(elements.border.classList.contains('reply-border')).toBe(true);
      expect(elements.content.classList.contains('reply-content')).toBe(true);
      expect(elements.mediaEl.classList.contains('reply-media')).toBe(true);
      expect(elements.title.classList.contains('reply-title')).toBe(true);
      expect(elements.title.getAttribute('dir')).toBe('auto');
      expect(elements.subtitle.classList.contains('reply-subtitle')).toBe(true);
      expect(elements.subtitle.getAttribute('dir')).toBe('auto');

      elements.container.classList.add('quote-like', 'quote-like-border');
      previewRegion.instance.setMediaVisible(true);
      expect(elements.container.classList.contains('is-media')).toBe(true);
      expect(elements.container.classList.contains('quote-like')).toBe(true);
      expect(elements.container.classList.contains('quote-like-border')).toBe(true);
      expect(elements.content.firstElementChild).toBe(elements.mediaEl);

      previewRegion.instance.setMediaVisible(false);
      expect(elements.container.classList.contains('is-media')).toBe(false);
      expect(elements.mediaEl.parentNode).toBeNull();
    } finally {
      previewRegion.unmount();
    }

    const replyContainer = new ReplyContainer('reply');
    try {
      expect(replyContainer.container.classList.contains('reply')).toBe(true);
      expect(replyContainer.border.classList.contains('reply-border')).toBe(true);
      expect(replyContainer.content.classList.contains('reply-content')).toBe(true);
      expect(replyContainer.title.classList.contains('reply-title')).toBe(true);
      expect(replyContainer.subtitle.classList.contains('reply-subtitle')).toBe(true);
      expect(replyContainer.mediaEl.parentNode).toBeNull();

      replyContainer.container.classList.add('quote-like', 'quote-like-hoverable');
      await replyContainer.fill({
        title: 'Ada Lovelace',
        subtitle: 'Hello Vapor',
        isStoryExpired: true
      });

      expect(replyContainer.title.textContent).toBe('Ada Lovelace');
      expect(replyContainer.subtitle.textContent).toBe('Hello Vapor');
      expect(replyContainer.container.classList.contains('is-expired-story')).toBe(true);
      expect(replyContainer.container.classList.contains('is-media')).toBe(false);
      expect(replyContainer.container.classList.contains('quote-like')).toBe(true);
      expect(replyContainer.container.classList.contains('quote-like-hoverable')).toBe(true);
    } finally {
      replyContainer.destroy();
    }
  });
});
