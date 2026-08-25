import rootScope from '@lib/rootScope';
import ListenerSetter from '@helpers/listenerSetter';
import {getMiddleware} from '@helpers/middleware';
import compareUint8Arrays from '@helpers/bytes/compareUint8Arrays';
import formatNumber from '@helpers/number/formatNumber';
import classNames from '@helpers/string/classNames';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import {i18n} from '@lib/langPack';
import Icon from '@components/icon';
import {createConfettiController} from '@components/confettiController';
import confettiStyles from '@components/confetti.module.scss';
import AppMediaViewerStatic from '@components/mediaViewer/static';
import StackedAvatars from '@components/stackedAvatars';
import {toastNew} from '@components/toast';
import wrapDocument from '@components/wrappers/document';
import wrapGeo from '@components/wrappers/geo';
import wrapPhoto from '@components/wrappers/photo';
import wrapSticker from '@components/wrappers/sticker';
import wrapVideo from '@components/wrappers/video';
import getPeerId from '@lib/appManagers/utils/peers/getPeerId';
import openPollResults from '@components/chat/bubbleParts/pollResultsLauncher';
import {
  getActivePollVoteRestriction,
  isExpiringPollVoteRestriction,
  isPollVoteRestrictionActive,
  isRegularPollMessage,
  parsePollVoteRestrictionError,
  POLL_VOTE_RESTRICTION_EXPIRY
} from '@appManagers/utils/polls/pollVoteRestriction';
import {getPollVoteRestrictionDisplayState, getPollVoteRestrictionText} from './pollVoteRestriction';
import {getRoundedPercentsFromResults} from './roundPercents';
import {hasSelectedCorrectAnswers} from './utilsNative';
import {shouldShufflePollOptions, shufflePollOptions} from './shuffle';
import styles from './styles.module.scss';

function element(tag, ...classes) {
  const node = document.createElement(tag);
  node.className = classNames(...classes);
  return node;
}

function appendText(target, textWithEntities) {
  if(!textWithEntities) return;
  target.append(wrapRichText(textWithEntities.text || '', {entities: textWithEntities.entities || []}));
}

function getPhoto(media) {
  return media?._ === 'messageMediaPhoto' && media.photo?._ === 'photo' ? media.photo : undefined;
}

function getDocument(media) {
  return media?._ === 'messageMediaDocument' && media.document?._ === 'document' ? media.document : undefined;
}

function getVideo(media) {
  const document = getDocument(media);
  return document && ['video', 'gif'].includes(document.type) ? document : undefined;
}

function getSticker(media) {
  const document = getDocument(media);
  return document?.sticker ? {document, media} : undefined;
}

function getGeo(media) {
  return ['messageMediaGeo', 'messageMediaVenue'].includes(media?._) ? media : undefined;
}

function getWebPage(media) {
  if(media?._ !== 'messageMediaWebPage' || !media.webpage || media.webpage._ === 'webPageNotModified') return;
  const webpage = media.webpage;
  if(!webpage.url && webpage._ !== 'webPagePending') return;
  return {
    media,
    photo: webpage._ === 'webPage' && webpage.photo?._ === 'photo' ? webpage.photo : undefined,
    url: webpage.url,
    webpage
  };
}

function pollType(poll) {
  if(poll.pFlags.closed) return 'Chat.Poll.Type.Closed';
  if(poll.pFlags.quiz) return poll.pFlags.public_voters ? 'Chat.Poll.Type.Quiz' : 'Chat.Poll.Type.AnonymousQuiz';
  return poll.pFlags.public_voters ? 'Chat.Poll.Type.Public' : 'Chat.Poll.Type.Anonymous';
}

function pollVotes(results, poll) {
  const count = results?.total_voters || 0;
  const key = count ? (poll.pFlags.quiz ? 'Chat.Quiz.MembersAnswered' : 'Chat.Poll.MembersVoted') :
    (poll.pFlags.closed ? 'Chat.Poll.TotalVotesResultEmpty' : 'Chat.Poll.TotalVotesEmpty');
  return i18n(key, count ? [formatNumber(count, 1)] : undefined);
}

function makeMessage(state) {
  return {
    ...state.message,
    media: {
      ...state.media,
      _: 'messageMediaPoll',
      poll: state.poll,
      results: state.results
    }
  };
}

function initialIndex(state, option) {
  return state.poll.answers.findIndex(value => value._ === 'pollAnswer' && compareUint8Arrays(value.option, option.option));
}

function showingResults(state) {
  return !!state.poll.chosenIndexes?.length || !!state.poll.pFlags.closed ||
    getPollVoteRestrictionDisplayState(activeRestriction(state), hideResults(state)).forceResults;
}

function hideResults(state) {
  return !!state.poll.pFlags.hide_results_until_close && !state.poll.pFlags.closed && !state.poll.pFlags.creator;
}

function activeRestriction(state) {
  return getActivePollVoteRestriction({
    restriction: state.serverRestriction?.restriction,
    hasVoted: !!state.poll.chosenIndexes?.length,
    closed: !!state.poll.pFlags.closed,
    creator: !!state.poll.pFlags.creator,
    isRegularMessage: isRegularPollMessage(state.message, state.isRegularSurface)
  });
}

function showRestriction(state, restriction) {
  const text = getPollVoteRestrictionText(state.poll, restriction);
  toastNew({...text, duration: 5000});
}

function setRestriction(state, restriction) {
  self.clearTimeout(state.restrictionTimeout);
  state.serverRestriction = isPollVoteRestrictionActive(restriction) ? restriction : undefined;
  if(state.serverRestriction && isExpiringPollVoteRestriction(state.serverRestriction.restriction)) {
    const delay = Math.max(0, state.serverRestriction.updatedAt + POLL_VOTE_RESTRICTION_EXPIRY - Date.now());
    state.restrictionTimeout = self.setTimeout(() => {
      state.serverRestriction = undefined;
      state.render();
    }, delay);
  }
}

function track(state, promise) {
  if(promise) state.loadPromises?.push(promise);
}

function registerViewerTarget(state, media, target) {
  const index = state.mediaTargets.length;
  state.mediaTargets.push({element: target, media});
  target.dataset.pollViewerIdx = String(index);
}

function renderMedia(state, media, target, compact = false) {
  const photo = getPhoto(media);
  const video = getVideo(media);
  const sticker = getSticker(media);
  const geo = getGeo(media);
  const webpage = getWebPage(media);
  const document = !video && getDocument(media);
  const size = compact ? 32 : 400;
  if(photo) {
    registerViewerTarget(state, photo, target);
    track(state, wrapPhoto({photo, container: target, boxWidth: size, boxHeight: size, middleware: state.renderMiddleware, lazyLoadQueue: state.lazyLoadQueue, loadPromises: state.loadPromises}));
  } else if(video) {
    registerViewerTarget(state, video, target);
    track(state, wrapVideo({doc: video, container: target, boxWidth: size, boxHeight: size, middleware: state.renderMiddleware, lazyLoadQueue: state.lazyLoadQueue, loadPromises: state.loadPromises, noInfo: compact, withPreview: true}));
  } else if(sticker) {
    track(state, wrapSticker({doc: sticker.document, div: target, width: size, height: size, middleware: state.renderMiddleware, lazyLoadQueue: state.lazyLoadQueue, loadPromises: state.loadPromises}));
  } else if(geo) {
    wrapGeo({messageMedia: geo, attachmentDiv: target, middleware: state.renderMiddleware, loadPromises: state.loadPromises || [], date: state.message.date, wrapOptions: {middleware: state.renderMiddleware, lazyLoadQueue: state.lazyLoadQueue, animationGroup: state.animationGroup}});
  } else if(webpage) {
    target.append(Icon('link', styles.pollOptionMediaLinkIcon));
    if(webpage.photo) track(state, wrapPhoto({photo: webpage.photo, container: target, boxWidth: size, boxHeight: size, middleware: state.renderMiddleware}));
  } else if(document) {
    const promise = wrapDocument({message: state.message, doc: document, middleware: state.renderMiddleware, lazyLoadQueue: state.lazyLoadQueue, loadPromises: state.loadPromises, withTime: false, canTranscribeVoice: false}).then(node => target.append(node));
    track(state, promise);
  }
}

function renderDescription(state, root) {
  const attached = state.media.attached_media;
  if(attached) {
    const wrapper = element('div', styles.pollDescriptionMediaWrapper);
    const media = element('div', styles.pollDescriptionMedia);
    renderMedia(state, attached, media);
    wrapper.append(media);
    root.append(wrapper);
  }
  if(state.message.message) {
    const description = element('div', styles.description);
    appendText(description, {text: state.message.message, entities: state.message.entities});
    root.append(description);
  }
}

function renderHeader(state, root) {
  const header = element('div', styles.header);
  const titleContainer = element('div', styles.headerTitleContainer);
  const title = element('div', styles.headerTitle);
  const subtitle = element('div', styles.headerSubtitle);
  appendText(title, state.poll.question);
  subtitle.append(i18n(pollType(state.poll)));
  if(state.results?.recent_voters?.length) {
    const avatars = new StackedAvatars({avatarSize: 22, middleware: state.renderMiddleware});
    avatars.render(state.results.recent_voters.slice(0, 3).map(getPeerId).filter(Boolean));
    subtitle.append(avatars.container);
  }
  titleContainer.append(title, subtitle);
  header.append(titleContainer);
  if(showingResults(state) && (state.results?.solution || state.results?.solution_media)) {
    const explanation = element('button', 'btn-icon');
    explanation.type = 'button';
    explanation.append(Icon('lamp'));
    explanation.addEventListener('click', () => {
      state.explanationOpen = !state.explanationOpen;
      state.render();
    });
    header.append(explanation);
  }
  root.append(header);
}

function renderExplanation(state, root) {
  if(!state.explanationOpen) return;
  const explanation = element('div', 'reply', 'quote-like', 'quote-like-border', styles.explanation);
  const content = element('div', 'reply-content');
  const title = element('div', 'reply-title');
  title.append(i18n('Chat.Quiz.Explanation'));
  content.append(title);
  if(state.results.solution) {
    const text = element('div', styles.explanationText, 'reply-subtitle');
    appendText(text, {text: state.results.solution, entities: state.results.solution_entities});
    content.append(text);
  }
  if(state.results.solution_media) {
    const media = element('div', styles.explanationMedia);
    renderMedia(state, state.results.solution_media, media);
    content.append(media);
  }
  explanation.append(content);
  root.append(explanation);
}

function createCheck(state, checked, round, result) {
  const input = document.createElement('input');
  input.type = round ? 'radio' : 'checkbox';
  input.checked = checked;
  input.tabIndex = -1;
  input.className = styles.checkbox;
  if(result?.correct) input.dataset.correct = '1';
  if(result && !result.correct) input.dataset.wrong = '1';
  return input;
}

function renderOption(state, option, shuffledIndex, root) {
  const index = initialIndex(state, option);
  const resultSource = state.results?.results?.[index];
  const result = showingResults(state) ? {
    chosen: !!state.poll.chosenIndexes?.includes(index),
    correct: !!state.poll.correctIndexes?.includes(index),
    percent: getRoundedPercentsFromResults(state.results)[index] || 0,
    voters: resultSource?.voters || 0
  } : undefined;
  const row = element('div', styles.pollOption, option.media && styles.hasMedia);
  row.dataset.pollOptionIdx = String(index);
  const click = element('button', styles.clickableArea, state.highlighted.has(index) && styles.hovered);
  click.type = 'button';
  click.setAttribute('aria-label', option.text.text);
  click.addEventListener('click', () => toggleOption(state, shuffledIndex));
  const check = element('div', styles.checkContainer);
  if(result && !hideResults(state)) {
    const percent = element('div', styles.percent);
    percent.textContent = result.percent + '%';
    check.append(percent);
  } else {
    check.append(createCheck(state, result ? result.chosen : state.chosen.has(shuffledIndex), !state.poll.pFlags.multiple_choice, result));
  }
  const label = element('div', styles.labelRow);
  const text = element('div', styles.labelText);
  appendText(text, option.text);
  label.append(text);
  if(result?.voters) {
    const stats = element('div', styles.labelStats);
    stats.textContent = formatNumber(result.voters, 1);
    label.append(stats);
  }
  if(result && !hideResults(state)) {
    const progress = element('div', styles.labelProgress, result.correct && styles.correct, state.poll.pFlags.quiz && !result.correct && styles.wrong);
    const fill = element('div', styles.labelProgressFill);
    fill.style.setProperty('--progress', String(result.percent / 100));
    progress.append(fill);
    label.append(progress);
  }
  row.append(click, check, element('div', styles.pollOptionSpacerFirst), label);
  if(option.media) {
    const media = element('div', styles.pollOptionSpacerLast);
    const preview = element('div', styles.pollOptionMedia, styles.stripped);
    renderMedia(state, option.media, preview, true);
    row.append(media, preview);
  }
  root.append(row);
}

async function toggleOption(state, index) {
  const restriction = activeRestriction(state);
  if(restriction) {
    showRestriction(state, restriction);
    return;
  }
  if(showingResults(state) || state.pending) return;
  if(!state.poll.pFlags.multiple_choice) {
    await sendVote(state, [index]);
    return;
  }
  if(state.chosen.has(index)) state.chosen.delete(index);
  else state.chosen.add(index);
  state.render();
}

async function sendVote(state, shuffledIndexes) {
  if(!shuffledIndexes.length || state.pending) return;
  state.pending = true;
  state.render();
  const indexes = shuffledIndexes.map(index => initialIndex(state, state.options[index])).filter(index => index !== -1);
  try {
    await rootScope.managers.appPollsManager.sendVote(makeMessage(state), indexes);
    setRestriction(state);
    state.chosen.clear();
  } catch(error) {
    const restriction = parsePollVoteRestrictionError(error?.type);
    if(!restriction) throw error;
    const value = {restriction, updatedAt: Date.now()};
    setRestriction(state, value);
    rootScope.managers.appPollsManager.setPollVoteRestriction(state.poll.id, restriction);
    showRestriction(state, restriction);
  } finally {
    state.pending = false;
    state.render();
  }
}

function renderAddOption(state, root) {
  if(!state.poll.pFlags.open_answers || showingResults(state) || activeRestriction(state) || state.options.length >= 12) return;
  const row = element('div', styles.pollOption, styles.hasMedia, styles.isAddOption, state.isOutgoing ? styles.isOutgoing : styles.isIncoming);
  const check = element('div', styles.checkContainer);
  check.append(Icon('add', styles.addOptionPlus));
  const label = element('div', styles.labelRow);
  const input = document.createElement('input');
  input.className = styles.inputFieldInput;
  input.placeholder = i18n('NewPoll.Option').textContent;
  input.maxLength = 100;
  input.value = state.newOption;
  input.addEventListener('input', () => state.newOption = input.value);
  input.addEventListener('keydown', async(event) => {
    if(event.key !== 'Enter') return;
    event.preventDefault();
    await addOption(state);
  });
  label.append(input);
  row.append(check, element('div', styles.pollOptionSpacerFirst), label);
  root.append(row);
}

async function addOption(state) {
  const text = state.newOption.trim();
  if(!text || state.pending) return;
  state.pending = true;
  state.render();
  try {
    await rootScope.managers.appPollsManager.addPollAnswer(makeMessage(state), {_: 'textWithEntities', text, entities: []});
    state.newOption = '';
  } catch(error) {
    const restriction = parsePollVoteRestrictionError(error?.type);
    if(!restriction) throw error;
    setRestriction(state, {restriction, updatedAt: Date.now()});
    showRestriction(state, restriction);
  } finally {
    state.pending = false;
    state.render();
  }
}

function renderFooter(state, root) {
  const footer = element('div', styles.footer);
  const button = element('button', styles.footerButton, state.isOutgoing && styles.outgoing);
  button.type = 'button';
  const canView = !activeRestriction(state) && state.poll.pFlags.public_voters && showingResults(state) && state.results?.results?.some(result => result.voters);
  if(canView) button.append(i18n('Chat.Poll.ViewVotes', [String(state.results.total_voters || 0)]));
  else if(state.chosen.size) button.append(i18n('Chat.Poll.SubmitVote'));
  else if(showingResults(state) || activeRestriction(state)) button.append(pollVotes(state.results, state.poll));
  else button.append(i18n('Chat.Poll.SelectAnOption'));
  const clickable = canView || state.chosen.size;
  button.disabled = !clickable || state.pending;
  button.classList.toggle(styles.clickable, !!clickable);
  button.addEventListener('click', () => {
    if(canView) openPollResults(makeMessage(state));
    else sendVote(state, [...state.chosen]);
  });
  footer.append(button);
  root.append(footer);
}

function renderCloseTimer(state, root) {
  if(state.poll.pFlags.closed || !state.poll.close_date) return;
  const remaining = Math.max(0, state.poll.close_date - state.serverTimeOffset - Date.now() / 1000);
  if(!remaining) return;
  const minutes = Math.floor(remaining / 60);
  const seconds = Math.floor(remaining % 60);
  const timer = element('div', styles.timer);
  timer.append(i18n('Chat.Poll.EndsIn', [`${minutes}:${String(seconds).padStart(2, '0')}`]));
  root.append(timer);
  if(remaining < 3660 && !state.timerTimeout) {
    state.timerTimeout = self.setTimeout(() => {
      state.timerTimeout = undefined;
      state.render();
    }, 1000 - Date.now() % 1000);
  }
}

function showConfetti(state) {
  state.confettiController?.dispose();
  const container = element('div', confettiStyles.container);
  const canvas = element('canvas', confettiStyles.canvas);
  container.append(canvas);
  state.element.prepend(container);
  state.confettiController = createConfettiController({
    canvas,
    getBounds: () => state.element.getBoundingClientRect(),
    onEnd: () => {
      state.confettiController?.dispose();
      state.confettiController = undefined;
      container.remove();
    }
  });
  state.confettiController.create({mode: 'poppers', size: 4, speedScale: 0.6, count: 50});
}

function syncOptions(state) {
  const current = state.poll.answers.filter(answer => answer._ === 'pollAnswer');
  if(!state.options.length) {
    state.options = shouldShufflePollOptions(state.poll) ? shufflePollOptions({options: current, userId: rootScope.myId, pollId: state.poll.id}) : current.slice();
    return;
  }
  const ordered = state.options.filter(option => current.some(value => compareUint8Arrays(option.option, value.option)));
  current.forEach((option) => {
    const index = ordered.findIndex(value => compareUint8Arrays(value.option, option.option));
    if(index === -1) ordered.push(option);
    else ordered[index] = option;
  });
  state.options = ordered;
}

export function createPollMessageContent(options) {
  const listenerSetter = new ListenerSetter();
  const renderHelper = getMiddleware();
  options.middleware.onDestroy(() => {
    self.clearTimeout(highlightTimeout);
    self.clearTimeout(state?.restrictionTimeout);
    self.clearTimeout(state?.timerTimeout);
    state?.confettiController?.dispose();
    listenerSetter.removeAll();
    renderHelper.destroy();
  });
  let highlightTimeout;
  const state = {
    ...options,
    chosen: new Set(),
    explanationOpen: false,
    highlighted: new Set(),
    newOption: '',
    options: [],
    pending: false,
    mediaTargets: [],
    serverTimeOffset: 0,
    renderMiddleware: renderHelper.get()
  };
  const render = state.render = () => {
    renderHelper.clean();
    state.renderMiddleware = renderHelper.get();
    syncOptions(state);
    state.mediaTargets = [];
    options.element.replaceChildren();
    options.element.className = classNames('poll-message-content', styles.container, state.isOutgoing && styles.outgoing);
    renderDescription(state, options.element);
    renderHeader(state, options.element);
    renderExplanation(state, options.element);
    state.options.forEach((option, index) => renderOption(state, option, index, options.element));
    renderAddOption(state, options.element);
    renderFooter(state, options.element);
    renderCloseTimer(state, options.element);
  };
  options.controls.highlightAnswer = (index) => {
    state.highlighted.clear();
    if(typeof index === 'number') state.highlighted.add(index);
    render();
  };
  options.controls.highlightAnswerWithTimeout = (index, timeout) => {
    self.clearTimeout(highlightTimeout);
    state.highlighted = new Set([index]);
    render();
    highlightTimeout = self.setTimeout(() => {
      state.highlighted.clear();
      render();
    }, timeout);
  };
  listenerSetter.add(rootScope)('poll_update', ({poll, results}) => {
    if(poll.id !== state.poll.id) return;
    state.poll = poll;
    state.results = results;
    if(poll.pFlags.quiz && hasSelectedCorrectAnswers(poll)) showConfetti(state);
    render();
  });
  listenerSetter.add(rootScope)('poll_vote_restriction', ({pollId, state: restriction}) => {
    if(pollId !== state.poll.id) return;
    setRestriction(state, restriction);
    render();
  });
  rootScope.managers.appPollsManager.getPollVoteRestriction(state.poll.id).then((restriction) => {
    if(!options.middleware()) return;
    setRestriction(state, restriction);
    render();
  });
  rootScope.managers.timeManager.getServerTimeOffset().then((offset) => {
    if(!options.middleware()) return;
    state.serverTimeOffset = offset;
    render();
  });
  options.controls.openMediaViewer = (index) => {
    const getTarget = (targetIndex) => {
      const target = state.mediaTargets[targetIndex];
      if(!target) return;
      return {
        media: target.media,
        element: target.element.querySelector('.media-video, .media-photo'),
        fromId: state.message.fromId,
        timestamp: state.message.date,
        peerId: state.message.peerId,
        mid: state.message.mid
      };
    };
    const target = getTarget(index);
    if(!target) return;
    new AppMediaViewerStatic().openMedia({
      ...target,
      allTargets: state.mediaTargets.map((_, targetIndex) => getTarget(targetIndex)),
      index,
      fromRight: 0
    });
  };
  render();
  return {
    update(message) {
      if(message.media?._ !== 'messageMediaPoll') return;
      state.message = message;
      state.media = message.media;
      state.poll = message.media.poll;
      state.results = message.media.results;
      render();
    }
  };
}
