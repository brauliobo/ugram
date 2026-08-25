import {beforeEach, describe, expect, it, vi} from 'vitest';

const {getPollVoteRestriction, listeners, openMedia, sendVote} = vi.hoisted(() => ({
  getPollVoteRestriction: vi.fn(async() => undefined),
  listeners: new Map(),
  openMedia: vi.fn(),
  sendVote: vi.fn(async() => {})
}));

vi.mock('@lib/rootScope', () => ({
  default: {
    addEventListener(type, listener) {
      const values = listeners.get(type) || new Set();
      values.add(listener);
      listeners.set(type, values);
    },
    managers: {
      appPollsManager: {
        addPollAnswer: vi.fn(async() => {}),
        getPollVoteRestriction,
        sendVote,
        setPollVoteRestriction: vi.fn()
      },
      timeManager: {getServerTimeOffset: vi.fn(async() => 0)}
    },
    myId: 7,
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    }
  }
}));

vi.mock('@components/icon', () => ({default: () => document.createElement('i')}));
vi.mock('@components/stackedAvatars', () => ({
  default: class {
    container = document.createElement('div');
    render() {}
  }
}));
vi.mock('@components/confettiController', () => ({
  createConfettiController: () => ({create: vi.fn(), dispose: vi.fn()})
}));
vi.mock('@components/mediaViewer/static', () => ({
  default: class {
    openMedia(options) {
      openMedia(options);
    }
  }
}));
vi.mock('@components/toast', () => ({toastNew: vi.fn()}));
vi.mock('@components/wrappers/document', () => ({default: vi.fn(async() => document.createElement('div'))}));
vi.mock('@components/wrappers/geo', () => ({default: vi.fn()}));
vi.mock('@components/wrappers/photo', () => ({default: vi.fn(async({container}) => container.append(document.createElement('img')))}));
vi.mock('@components/wrappers/sticker', () => ({default: vi.fn(async() => {})}));
vi.mock('@components/wrappers/video', () => ({default: vi.fn(async({container}) => container.append(document.createElement('video')))}));
vi.mock('@components/chat/bubbleParts/pollResultsLauncher', () => ({default: vi.fn()}));
vi.mock('@lib/langPack', () => ({
  i18n(key, args) {
    const fragment = document.createDocumentFragment();
    fragment.append(`${key}${args?.length ? `:${args.join(',')}` : ''}`);
    return fragment;
  }
}));
vi.mock('@lib/richTextProcessor/wrapRichText', () => ({default: text => document.createTextNode(text)}));

import {createPollMessageContent} from './pollMessageContentNative';

function createParentMiddleware() {
  const cleanups = [];
  const middleware = () => true;
  middleware.onDestroy = cleanup => cleanups.push(cleanup);
  middleware.destroy = () => cleanups.splice(0).forEach(cleanup => cleanup());
  return middleware;
}

function createOptions(pFlags = {}) {
  const poll = {
    _: 'poll',
    answers: [
      {_: 'pollAnswer', option: new Uint8Array([1]), text: {_: 'textWithEntities', text: 'One', entities: []}},
      {_: 'pollAnswer', option: new Uint8Array([2]), text: {_: 'textWithEntities', text: 'Two', entities: []}}
    ],
    id: 'poll-1',
    pFlags: {multiple_choice: true, ...pFlags},
    question: {_: 'textWithEntities', text: 'Question', entities: []}
  };
  const media = {_: 'messageMediaPoll', poll, results: {results: [{voters: 0}, {voters: 0}], total_voters: 0}};
  const message = {_: 'message', date: 1, fromId: 8, media, mid: 4, peerId: 9, pFlags: {}};
  return {
    controls: {},
    element: document.createElement('div'),
    isOutgoing: false,
    isRegularSurface: true,
    loadPromises: [],
    media,
    message,
    middleware: createParentMiddleware(),
    poll,
    results: media.results
  };
}

function clickOption(options, index) {
  options.element.querySelector(`[data-poll-option-idx="${index}"] button`).click();
}

describe('native poll message content', () => {
  beforeEach(() => {
    listeners.clear();
    sendVote.mockClear();
    getPollVoteRestriction.mockClear();
    openMedia.mockClear();
  });

  it('keeps multiple-choice selection local until the footer submits it', async() => {
    const options = createOptions();
    createPollMessageContent(options);

    clickOption(options, 0);
    clickOption(options, 1);
    expect(sendVote).not.toHaveBeenCalled();

    options.element.querySelector('footer, div:last-child')?.click();
    const buttons = options.element.querySelectorAll('button');
    buttons[buttons.length - 1].click();
    await vi.waitFor(() => expect(sendVote).toHaveBeenCalledWith(expect.any(Object), [0, 1]));
    options.middleware.destroy();
  });

  it('submits a single-choice answer immediately', async() => {
    const options = createOptions({multiple_choice: false});
    createPollMessageContent(options);

    clickOption(options, 1);
    await vi.waitFor(() => expect(sendVote).toHaveBeenCalledWith(expect.any(Object), [1]));
    options.middleware.destroy();
  });

  it('updates edited polls through the same native owner', () => {
    const options = createOptions();
    const controller = createPollMessageContent(options);
    const edited = createOptions().message;
    edited.media.poll.question.text = 'Edited question';

    controller.update(edited);

    expect(options.element.textContent).toContain('Edited question');
    options.middleware.destroy();
    expect([...listeners.values()].every(values => values.size === 0)).toBe(true);
  });
});
