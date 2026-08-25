import {existsSync, readFileSync} from 'node:fs';
import {dirname, extname, resolve} from 'node:path';
import {compileTemplate, parse} from '@vue/compiler-sfc';
import {mountChatBubbleList} from '@components/chat/bubbleListVue';
import {mountMessageBubbleShell} from '@components/chat/messageBubbleShellVue';
import {describe, expect, it, vi} from 'vitest';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const sourceRoot = resolve(dirname(new URL(import.meta.url).pathname), '../..');
const aliases = {
  '@appManagers/': 'lib/appManagers/',
  '@components/': 'components/',
  '@helpers/': 'helpers/',
  '@lib/': 'lib/'
};

function resolveSourceImport(owner, specifier) {
  let base;
  if(specifier.startsWith('.')) base = resolve(dirname(owner), specifier);
  else {
    const alias = Object.keys(aliases).find(value => specifier.startsWith(value));
    if(!alias) return;
    base = resolve(sourceRoot, aliases[alias], specifier.slice(alias.length));
  }
  const candidates = extname(base) ? [base] : [base + '.js', base + '.jsx', resolve(base, 'index.js'), resolve(base, 'index.jsx')];
  return candidates.find(existsSync);
}

function collectSourceGraph(entry, boundary) {
  const pending = [entry];
  const visited = new Map();
  while(pending.length) {
    const file = pending.pop();
    if(visited.has(file)) continue;
    const source = readFileSync(file, 'utf8');
    visited.set(file, source);
    for(const match of source.matchAll(/(?:from\s+|import\s*\()(['"])([^'"]+)\1/g)) {
      const dependency = resolveSourceImport(file, match[2]);
      if(dependency?.startsWith(boundary)) pending.push(dependency);
    }
  }
  return visited;
}

function compileVue(path) {
  const parsed = parse(read(path), {filename: path});
  expect(parsed.errors).toEqual([]);
  const template = parsed.descriptor.template;
  expect(template.lang).toBe('pug');
  const compiled = compileTemplate({
    filename: path,
    id: path,
    preprocessLang: template.lang,
    source: template.content
  });
  expect(compiled.errors).toEqual([]);
}

describe('native Vue chat bubble shells', () => {
  it('compiles the list and row Pug templates', () => {
    compileVue('../../vue/chat/messages/ChatBubbleList.vue');
    compileVue('../../vue/chat/messages/ChecklistBubble.vue');
    compileVue('../../vue/chat/messages/ChecklistItem.vue');
    compileVue('../../vue/chat/messages/ConfettiCanvas.vue');
    compileVue('../../vue/chat/messages/MessageBubbleShell.vue');
    compileVue('../../vue/chat/messages/MessageEntityText.vue');
    compileVue('../../vue/chat/messages/MessageSummaryButton.vue');
  });

  it('owns the history-list structure and accessibility contract in Vue', () => {
    const shell = mountChatBubbleList();
    document.body.append(shell.container);

    expect(shell.container.dataset.testid).toBe('chat-bubble-list');
    expect(shell.chatInner.getAttribute('role')).toBe('log');
    expect(shell.chatInner.getAttribute('aria-live')).toBe('polite');
    expect([...shell.remover.classList]).toEqual(expect.arrayContaining(['bubbles-remover', 'bubbles-inner']));
    expect(shell.scrollableContainer.classList.contains('bubbles-scrollable')).toBe(true);

    const container = shell.container;
    shell.destroy();
    expect(container.isConnected).toBe(false);
  });

  it('exposes stable regular and service row hosts', () => {
    const onDestroy = vi.fn();
    const bubble = document.createElement('div');
    const shell = mountMessageBubbleShell({
      bubble,
      middleware: {onDestroy}
    });
    document.body.append(bubble);

    expect(shell.contentWrapper.classList.contains('bubble-content-wrapper')).toBe(true);
    expect(shell.bubbleContent.classList.contains('bubble-content')).toBe(true);
    expect([...shell.message.classList]).toEqual(expect.arrayContaining(['message', 'spoilers-container']));
    expect([...shell.service.classList]).toEqual(expect.arrayContaining(['service-msg', 'hide']));
    expect(onDestroy).toHaveBeenCalledOnce();

    shell.service.append('joined the group');
    expect(shell.showService()).toBe(shell.service);
    expect(shell.message.classList.contains('hide')).toBe(true);
    expect(shell.service.classList.contains('hide')).toBe(false);

    shell.message.append('hello');
    expect(shell.showRegular()).toBe(shell.message);
    expect(shell.service.classList.contains('hide')).toBe(true);
    expect(shell.message.classList.contains('hide')).toBe(false);

    shell.destroy();
    expect(bubble.childElementCount).toBe(0);
  });

  it('keeps the new bubble ownership boundary free of Solid and imperative shell creation', () => {
    const shellSources = [
      '../../vue/chat/messages/ChatBubbleList.vue',
      '../../vue/chat/messages/MessageBubbleShell.vue',
      '../../vue/chat/messages/MessageSummaryButton.vue',
      './bubbleListVue.js',
      './messageBubbleShellVue.js',
      './messageSummaryButtonVue.js'
    ].map(read).join('\n');
    const checklistSources = [
      '../../vue/chat/messages/ChecklistBubble.vue',
      '../../vue/chat/messages/ChecklistItem.vue',
      '../../vue/chat/messages/ConfettiCanvas.vue',
      '../../vue/chat/messages/MessageEntityText.vue',
      './bubbles/checklistController.js',
      './checklistBubbleVue.js',
      '../confettiController.js',
      '../vueTabs/SessionAvatar.vue',
      '../vueTabs/SessionPeerTitle.vue',
      '../vueTabs/activeSessionsPeerTitle.js',
      '../vueTabs/sessionAvatarController.js'
    ].map(read).join('\n');
    const sources = shellSources + [
      './bubbleStateControllers.js',
      '../translatableMessage.js',
      '../stories/storyMediaController.js',
      '../wrappers/webPage.js'
    ].map(read).join('\n') + checklistSources;
    const bubbles = read('./bubbles.js');

    expect(sources).not.toMatch(/solid-js|@helpers\/solid|@lib\/solidjs|invokeApi/);
    expect(shellSources).not.toContain('__awaiter');
    expect(shellSources).not.toMatch(/\bcreate(?:Vapor)?App\b/);
    expect(read('./bubbleListVue.js')).toContain('mode: VueRegionMode.PURE_VAPOR');
    expect(read('./messageBubbleShellVue.js')).toContain('mode: VueRegionMode.PURE_VAPOR');
    expect(read('./messageSummaryButtonVue.js')).toContain('mode: VueRegionMode.PURE_VAPOR');
    expect(bubbles).toContain('mountChatBubbleList()');
    expect(bubbles).toContain('mountMessageBubbleShell({bubble, middleware})');
    expect(bubbles).not.toContain("from 'solid-js/web'");
    expect(bubbles).not.toContain("container.classList.add('bubbles', 'scrolled-down')");
    expect(bubbles).not.toContain("messageDiv.classList.add('message', 'spoilers-container')");
    expect(bubbles).not.toContain('@helpers/solid/appSettings');
    expect(bubbles).not.toContain('@helpers/solid/peers');
    expect(bubbles).toContain('bindMessageForwardability({');
    expect(bubbles).toContain('createStoryMediaController({');
    expect(bubbles).toContain('mountMessageSummaryButton({');
    expect(bubbles).toContain('mountChecklistBubble({');
    expect(bubbles).not.toContain("from '@components/chat/bubbles/checklist'");
    expect(bubbles).not.toMatch(/(?:renderComponent|wrapSomeSolid)\(ChecklistBubble/);
    expect(bubbles).toContain('createUnknownUserBubble({');
    expect(bubbles).not.toContain("from '@components/chat/bubbles/unknownUser.jsx'");
    expect(bubbles).not.toMatch(/(?:renderComponent|wrapSomeSolid)\(UnknownUserBubble/);
    expect(read('./bubbles/unknownUser.js')).not.toMatch(/solid-js|@helpers\/solid|@lib\/solidjs|\.jsx['"]|renderComponent/);
    expect(existsSync(resolve(sourceRoot, 'components/chat/bubbles/unknownUser.jsx'))).toBe(false);
    expect(bubbles).toContain('createStarGiftOfferBubble({');
    expect(bubbles).toContain('createStarGiftOfferReplyMarkup({');
    expect(bubbles).not.toContain('wrapSolidComponent');
    expect(read('./bubbles/starGiftOffer.js')).not.toMatch(/solid-js|@helpers\/solid|@lib\/solidjs|\.jsx['"]|renderComponent/);
    expect(existsSync(resolve(sourceRoot, 'components/chat/bubbles/starGiftOffer.jsx'))).toBe(false);
    expect(checklistSources).not.toMatch(/solid-js|@helpers\/solid|@lib\/solidjs|\.jsx['"]|invokeApi/);
    expect(existsSync(resolve(sourceRoot, 'components/chat/bubbles/checklist.jsx'))).toBe(false);
    expect(bubbles).toContain('createRichMessageBubble({');
    expect(bubbles).not.toMatch(/renderComponent\(\{[\s\S]{0,160}RichMessageBubble/);
    expect(read('./bubbles/richMessage.js')).not.toMatch(/solid-js|@helpers\/solid|@lib\/solidjs|\.jsx['"]|renderComponent/);
    expect(existsSync(resolve(sourceRoot, 'components/chat/bubbles/richMessage.jsx'))).toBe(false);
    expect(bubbles).toContain('textController: textController.accessor');
    expect(bubbles).not.toMatch(/\bcreate(?:Root|Effect|Signal)\(/);
    expect(bubbles).not.toContain('createRoot((dispose) => {\n                    middleware.onDestroy(dispose);\n                    WebPageBox');
  });

  it('keeps the native admin-log render graph transitively free of Solid and JSX', () => {
    const entry = resolve(sourceRoot, 'components/chat/bubbleParts/adminLogsResolver/index.js');
    const boundary = resolve(sourceRoot, 'components/chat/bubbleParts/adminLogsResolver');
    const graph = collectSourceGraph(entry, boundary);
    const violations = [];

    for(const [file, source] of graph) {
      if(/from ['"]solid-js|@helpers\/solid|@lib\/solidjs/.test(source)) {
        violations.push(file.slice(sourceRoot.length + 1));
      }
    }

    expect(violations).toEqual([]);
    expect(graph.has(resolve(sourceRoot, 'components/chat/bubbleParts/adminLogsResolver/copyTextHelpers.js'))).toBe(true);
    expect([...graph.keys()].some(file => file.endsWith('.jsx'))).toBe(false);
    expect(read('./bubbles.js')).toContain("import('./bubbleParts/adminLogsResolver/index.js')");
    expect(read('./bubbles.js')).not.toContain('adminLogsResolver/index.jsx');
  });

});
