import {beforeEach, describe, expect, it, vi} from 'vitest';

const {confettiCreate, getPollVoteRestriction, listeners, openMedia, sendVote, wrapPhotoMock} = vi.hoisted(() => ({
  confettiCreate: vi.fn(),
  getPollVoteRestriction: vi.fn(async() => undefined),
  listeners: new Map(),
  openMedia: vi.fn(),
  sendVote: vi.fn(async() => {}),
  wrapPhotoMock: vi.fn(async({container}) => container.append(document.createElement('img')))
}));

vi.mock('@backend', async(importOriginal) => {
  const actual = await importOriginal();
  return {
    default: {
      get model() {
        return actual.default.model;
      },
      polls: {
        addPollAnswer: vi.fn(async() => {}),
        getPollVoteRestriction,
        sendVote,
        setPollVoteRestriction: vi.fn()
      },
      session: {getServerTimeOffset: vi.fn(async() => 0)}
    }
  };
});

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
  createConfettiController: () => ({create: confettiCreate, dispose: vi.fn()})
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
vi.mock('@components/wrappers/photo', () => ({default: wrapPhotoMock}));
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
    confettiCreate.mockClear();
    sendVote.mockClear();
    getPollVoteRestriction.mockClear();
    openMedia.mockClear();
    wrapPhotoMock.mockClear();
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

  it('preserves option rows, media, and add-option input across mount settles, toggleOption, highlight, and poll_update', async() => {
    const options = createOptions({open_answers: true});
    options.poll.answers[0].media = {_: 'messageMediaPhoto', photo: {_: 'photo', id: 'p1'}};
    document.body.append(options.element);
    createPollMessageContent(options);

    const row0 = options.element.querySelector('[data-poll-option-idx="0"]');
    const input = options.element.querySelector('input[placeholder="NewPoll.Option"]');
    expect(row0).toBeTruthy();
    expect(input).toBeTruthy();
    expect(wrapPhotoMock).toHaveBeenCalledTimes(1);

    input.focus();
    input.value = 'Draft option';
    input.dispatchEvent(new Event('input'));

    // Flush async mount promises (getPollVoteRestriction -> undefined, getServerTimeOffset -> 0)
    await Promise.resolve();
    await Promise.resolve();
    expect(options.element.querySelector('[data-poll-option-idx="0"]')).toBe(row0);
    expect(wrapPhotoMock).toHaveBeenCalledTimes(1);

    // toggleOption + highlightAnswer must preserve DOM nodes and input focus
    clickOption(options, 0);
    options.controls.highlightAnswer(0);
    expect(options.element.querySelector('[data-poll-option-idx="0"]')).toBe(row0);
    expect(options.element.querySelector('input[placeholder="NewPoll.Option"]')).toBe(input);
    expect(document.activeElement).toBe(input);

    // poll_update with same options updates percentages in place without destroying row or media
    const nextPoll = {...options.poll, chosenIndexes: [0]};
    const nextResults = {results: [{voters: 3}, {voters: 1}], total_voters: 4};
    listeners.get('poll_update')?.forEach((fn) => fn({poll: nextPoll, results: nextResults}));
    expect(options.element.querySelector('[data-poll-option-idx="0"]')).toBe(row0);
    expect(wrapPhotoMock).toHaveBeenCalledTimes(1);
    expect(row0.textContent).toContain('75%');

    options.middleware.destroy();
    options.element.remove();
  });

  it('mounts quiz confetti after DOM update so canvas is preserved', () => {
    const options = createOptions({multiple_choice: false, quiz: true});
    createPollMessageContent(options);
    const nextPoll = {...options.poll, chosenIndexes: [0], correctIndexes: [0]};
    const nextResults = {results: [{voters: 1, pFlags: {correct: true}}, {voters: 0}], total_voters: 1};
    listeners.get('poll_update')?.forEach((fn) => fn({poll: nextPoll, results: nextResults}));

    expect(confettiCreate).toHaveBeenCalledTimes(1);
    expect(options.element.querySelector('canvas')).not.toBeNull();
    options.middleware.destroy();
  });

  it('updates close timer textContent in place on 1s ticks without rebuilding options', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(1700000000000);
      const nowSec = Math.floor(Date.now() / 1000);
      const options = createOptions();
      options.poll.close_date = nowSec + 125;
      createPollMessageContent(options);

      const row0 = options.element.querySelector('[data-poll-option-idx="0"]');
      const timerEl = options.element.lastElementChild;
      expect(timerEl.textContent).toBe('Chat.Poll.EndsIn:2:05');

      vi.advanceTimersByTime(1000);
      expect(options.element.querySelector('[data-poll-option-idx="0"]')).toBe(row0);
      expect(options.element.lastElementChild).toBe(timerEl);
      expect(timerEl.textContent).toBe('Chat.Poll.EndsIn:2:04');

      options.middleware.destroy();
    } finally {
      vi.useRealTimers();
    }
  });
});
