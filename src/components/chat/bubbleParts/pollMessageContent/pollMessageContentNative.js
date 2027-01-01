import ListenerSetter from '@helpers/listenerSetter';
import {getMiddleware} from '@helpers/middleware';
import compareUint8Arrays from '@helpers/bytes/compareUint8Arrays';
import deepEqual from '@helpers/object/deepEqual';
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
import openPollResults from '@components/chat/bubbleParts/pollResultsLauncher';
import {getPollVoteRestrictionDisplayState, getPollVoteRestrictionText} from './pollVoteRestriction';
import {getRoundedPercentsFromResults} from './roundPercents';
import {hasSelectedCorrectAnswers} from './utilsNative';
import {shouldShufflePollOptions, shufflePollOptions} from './shuffle';
import styles from './styles.module.scss';
import backend, {BACKEND_EVENTS} from '@backend';
import {MediaKind, WebPageKind} from '@backend/model';

function element(tag, ...classes) {
  const node = document.createElement(tag);
  node.className = classNames(...classes);
  return node;
}

function appendText(target, textWithEntities) {
  if(!textWithEntities) return;
  target.append(wrapRichText(textWithEntities.text || '', {entities: textWithEntities.entities || []}));
}

function optionKey(option) {
  return Array.from(option?.option || []).join(',');
}

function getPhoto(media) {
  return backend.model.media.kind(media) === MediaKind.PHOTO && backend.model.media.isPhoto(media.photo) ? media.photo : undefined;
}

function getDocument(media) {
  return backend.model.media.kind(media) === MediaKind.DOCUMENT && backend.model.media.isDocument(media.document) ? media.document : undefined;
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
  const k = backend.model.media.kind(media);
  return k === MediaKind.GEO || k === MediaKind.VENUE ? media : undefined;
}

function getWebPage(media) {
  const mediaModel = backend.model.media;
  if(mediaModel.kind(media) !== MediaKind.WEB_PAGE || !media.webpage) return;
  const wpKind = mediaModel.webPageKind(media.webpage);
  if(wpKind === WebPageKind.NOT_MODIFIED) return;
  const webpage = media.webpage;
  if(!webpage.url && wpKind !== WebPageKind.PENDING) return;
  return {
    media,
    photo: wpKind === WebPageKind.LOADED && mediaModel.isPhoto(webpage.photo) ? webpage.photo : undefined,
    url: webpage.url,
    webpage
  };
}

function pollType(poll) {
  const pollModel = backend.model.poll;
  if(pollModel.isClosed(poll)) return 'Chat.Poll.Type.Closed';
  if(pollModel.isQuiz(poll)) return pollModel.isPublicVoters(poll) ? 'Chat.Poll.Type.Quiz' : 'Chat.Poll.Type.AnonymousQuiz';
  return pollModel.isPublicVoters(poll) ? 'Chat.Poll.Type.Public' : 'Chat.Poll.Type.Anonymous';
}

function pollVotes(results, poll) {
  const count = backend.model.poll.totalVoters(results) || 0;
  const key = count ? (backend.model.poll.isQuiz(poll) ? 'Chat.Quiz.MembersAnswered' : 'Chat.Poll.MembersVoted') :
    (backend.model.poll.isClosed(poll) ? 'Chat.Poll.TotalVotesResultEmpty' : 'Chat.Poll.TotalVotesEmpty');
  return i18n(key, count ? [formatNumber(count, 1)] : undefined);
}

function makeMessage(state) {
  return {
    ...state.message,
    media: backend.model.poll.buildPollMedia(state.media, state.poll, state.results)
  };
}

function initialIndex(state, option) {
  return state.poll.answers.findIndex((value) => backend.model.poll.isPollAnswer(value) && compareUint8Arrays(value.option, option.option));
}

function showingResults(state) {
  return !!state.poll.chosenIndexes?.length || backend.model.poll.isClosed(state.poll) ||
    getPollVoteRestrictionDisplayState(activeRestriction(state), hideResults(state)).forceResults;
}

function hideResults(state) {
  const pollModel = backend.model.poll;
  return pollModel.isHideResultsUntilClose(state.poll) && !pollModel.isClosed(state.poll) && !pollModel.isCreator(state.poll);
}

function activeRestriction(state) {
  const pollModel = backend.model.poll;
  return pollModel.activeVoteRestriction({
    restriction: state.serverRestriction?.restriction,
    hasVoted: !!state.poll.chosenIndexes?.length,
    closed: pollModel.isClosed(state.poll),
    creator: pollModel.isCreator(state.poll),
    isRegularMessage: pollModel.isRegularPollMessage(state.message, state.isRegularSurface)
  });
}

function showRestriction(state, restriction) {
  const text = getPollVoteRestrictionText(state.poll, restriction);
  toastNew({...text, duration: 5000});
}

function isSameRestriction(prev, next) {
  if(!prev && !next) return true;
  if(!prev || !next) return false;
  return prev.restriction === next.restriction && prev.updatedAt === next.updatedAt;
}

function setRestriction(state, restriction) {
  self.clearTimeout(state.restrictionTimeout);
  state.restrictionTimeout = undefined;
  const pollModel = backend.model.poll;
  const next = pollModel.isVoteRestrictionActive(restriction) ? restriction : undefined;
  const changed = !isSameRestriction(state.serverRestriction, next);
  state.serverRestriction = next;
  if(state.serverRestriction && pollModel.isExpiringVoteRestriction(state.serverRestriction.restriction)) {
    const delay = Math.max(0, state.serverRestriction.updatedAt + pollModel.voteRestrictionExpiryMs() - Date.now());
    state.restrictionTimeout = self.setTimeout(() => {
      state.restrictionTimeout = undefined;
      if(!state.middleware()) return;
      state.serverRestriction = undefined;
      state.render();
    }, delay);
  }
  return changed;
}

function track(state, promise) {
  if(promise) state.loadPromises?.push(promise);
}

function rebuildMediaTargets(state) {
  state.mediaTargets = [
    ...state.descriptionTargets,
    ...state.explanationTargets,
    ...state.optionTargets
  ];
  state.mediaTargets.forEach((entry, index) => {
    entry.element.dataset.pollViewerIdx = String(index);
  });
}

function registerViewerTarget(targets, media, target) {
  targets.push({element: target, media});
}

function renderMedia(state, media, target, middleware, targets, part) {
  const compact = typeof part === 'number';
  const upload = state.message.uploads?.find((item) => item.part === part);
  const photo = getPhoto(media);
  const video = getVideo(media);
  const sticker = getSticker(media);
  const geo = getGeo(media);
  const webpage = getWebPage(media);
  const document = !video && getDocument(media);
  const size = compact ? 32 : 400;
  if(photo) {
    registerViewerTarget(targets, photo, target);
    track(state, wrapPhoto({photo, upload, container: target, boxWidth: size, boxHeight: size, middleware, lazyLoadQueue: state.lazyLoadQueue, loadPromises: state.loadPromises}));
  } else if(video) {
    registerViewerTarget(targets, video, target);
    track(state, wrapVideo({doc: video, upload, container: target, boxWidth: size, boxHeight: size, middleware, lazyLoadQueue: state.lazyLoadQueue, loadPromises: state.loadPromises, noInfo: compact, withPreview: true}));
  } else if(sticker) {
    track(state, wrapSticker({doc: sticker.document, div: target, width: size, height: size, middleware, lazyLoadQueue: state.lazyLoadQueue, loadPromises: state.loadPromises}));
  } else if(geo) {
    wrapGeo({messageMedia: geo, attachmentDiv: target, middleware, loadPromises: state.loadPromises || [], date: backend.model.message.date(state.message), wrapOptions: {middleware, lazyLoadQueue: state.lazyLoadQueue, animationGroup: state.animationGroup}});
  } else if(webpage) {
    target.append(Icon('link', styles.pollOptionMediaLinkIcon));
    if(webpage.photo) track(state, wrapPhoto({photo: webpage.photo, container: target, boxWidth: size, boxHeight: size, middleware}));
  } else if(document) {
    const promise = wrapDocument({message: state.message, upload, doc: document, middleware, lazyLoadQueue: state.lazyLoadQueue, loadPromises: state.loadPromises, withTime: false, canTranscribeVoice: false}).then((node) => {
      if(middleware()) target.append(node);
    });
    track(state, promise);
  }
}

function syncDescription(state) {
  const {dom} = state;
  const attached = backend.model.poll.attachedMedia(state.media);
  if(!deepEqual(dom.attachedMedia, attached)) {
    state.descriptionHelper.clean();
    state.descriptionTargets = [];
    dom.descriptionMediaWrapper?.remove();
    dom.descriptionMediaWrapper = undefined;
    dom.attachedMedia = attached;
    if(attached) {
      const wrapper = element('div', styles.pollDescriptionMediaWrapper);
      const media = element('div', styles.pollDescriptionMedia);
      renderMedia(state, attached, media, state.descriptionHelper.get(), state.descriptionTargets, 'description');
      wrapper.append(media);
      dom.descriptionMediaWrapper = wrapper;
      const anchor = dom.descriptionEl || dom.header;
      anchor.before(wrapper);
    }
    rebuildMediaTargets(state);
  }
  const msgText = backend.model.message.text(state.message);
  const msgEntities = state.message.entities || [];
  if(msgText) {
    if(!dom.descriptionEl || dom.descriptionText !== msgText || !deepEqual(dom.descriptionEntities, msgEntities)) {
      if(!dom.descriptionEl) {
        dom.descriptionEl = element('div', styles.description);
        dom.header.before(dom.descriptionEl);
      } else {
        dom.descriptionEl.replaceChildren();
      }
      appendText(dom.descriptionEl, {text: msgText, entities: msgEntities});
      dom.descriptionText = msgText;
      dom.descriptionEntities = msgEntities;
    }
  } else if(dom.descriptionEl) {
    dom.descriptionEl.remove();
    dom.descriptionEl = undefined;
    dom.descriptionText = undefined;
    dom.descriptionEntities = undefined;
  }
}

function syncHeader(state) {
  const {dom} = state;
  const question = state.poll.question;
  if(dom.questionText !== question?.text || !deepEqual(dom.questionEntities, question?.entities)) {
    dom.headerTitle.replaceChildren();
    appendText(dom.headerTitle, question);
    dom.questionText = question?.text;
    dom.questionEntities = question?.entities;
  }
  const nextTypeKey = pollType(state.poll);
  if(dom.pollTypeKey !== nextTypeKey) {
    dom.headerTypeEl.replaceChildren(i18n(nextTypeKey));
    dom.pollTypeKey = nextTypeKey;
  }
  const recentVoterPeerIds = backend.model.poll.recentVoterPeerIds(state.results);
  const voterPeerIds = recentVoterPeerIds.length ?
    recentVoterPeerIds.slice(0, 3).filter(Boolean) :
    [];
  const votersKey = voterPeerIds.join(',');
  if(voterPeerIds.length) {
    if(!dom.stackedAvatars) {
      dom.stackedAvatars = new StackedAvatars({avatarSize: 22, middleware: state.avatarsHelper.get()});
      dom.headerSubtitle.append(dom.stackedAvatars.container);
    }
    if(dom.votersKey !== votersKey) {
      dom.stackedAvatars.render(voterPeerIds);
      dom.votersKey = votersKey;
    }
  } else if(dom.stackedAvatars) {
    dom.stackedAvatars.container.remove();
    dom.stackedAvatars = undefined;
    dom.votersKey = '';
    state.avatarsHelper.clean();
  }
  const solutionDetails = backend.model.poll.solution(state.results);
  const hasExplanation = showingResults(state) && !!(solutionDetails?.text || solutionDetails?.media);
  if(hasExplanation && !dom.explanationBtn) {
    const explanation = element('button', 'btn-icon');
    explanation.type = 'button';
    explanation.append(Icon('lamp'));
    explanation.addEventListener('click', () => {
      state.explanationOpen = !state.explanationOpen;
      syncExplanation(state);
    });
    dom.explanationBtn = explanation;
    dom.header.append(explanation);
  } else if(!hasExplanation && dom.explanationBtn) {
    dom.explanationBtn.remove();
    dom.explanationBtn = undefined;
  }
}

function syncExplanation(state) {
  const {dom} = state;
  const solutionDetails = backend.model.poll.solution(state.results);
  const shouldShow = state.explanationOpen && showingResults(state) && !!(solutionDetails?.text || solutionDetails?.media);
  if(!shouldShow) {
    if(dom.explanationEl) {
      dom.explanationEl.remove();
      dom.explanationEl = undefined;
      dom.explanationSolution = undefined;
      dom.explanationEntities = undefined;
      dom.explanationMedia = undefined;
      state.explanationHelper.clean();
      state.explanationTargets = [];
      rebuildMediaTargets(state);
    }
    return;
  }
  const solution = solutionDetails?.text;
  const solutionEntities = solutionDetails?.entities;
  const solutionMedia = solutionDetails?.media;
  if(
    dom.explanationEl &&
    dom.explanationSolution === solution &&
    deepEqual(dom.explanationEntities, solutionEntities) &&
    deepEqual(dom.explanationMedia, solutionMedia)
  ) {
    return;
  }
  state.explanationHelper.clean();
  state.explanationTargets = [];
  dom.explanationEl?.remove();
  const explanation = element('div', 'reply', 'quote-like', 'quote-like-border', styles.explanation);
  const content = element('div', 'reply-content');
  const title = element('div', 'reply-title');
  title.append(i18n('Chat.Quiz.Explanation'));
  content.append(title);
  if(solution) {
    const text = element('div', styles.explanationText, 'reply-subtitle');
    appendText(text, {text: solution, entities: solutionEntities});
    content.append(text);
  }
  if(solutionMedia) {
    const media = element('div', styles.explanationMedia);
    renderMedia(state, solutionMedia, media, state.explanationHelper.get(), state.explanationTargets, 'explanation');
    content.append(media);
  }
  explanation.append(content);
  dom.header.after(explanation);
  dom.explanationEl = explanation;
  dom.explanationSolution = solution;
  dom.explanationEntities = solutionEntities;
  dom.explanationMedia = solutionMedia;
  rebuildMediaTargets(state);
}

function createCheck(checked, round, result) {
  const input = document.createElement('input');
  input.type = round ? 'radio' : 'checkbox';
  input.checked = checked;
  input.tabIndex = -1;
  input.className = styles.checkbox;
  if(result?.correct) input.dataset.correct = '1';
  if(result && !result.correct) input.dataset.wrong = '1';
  return input;
}

function updateCheckInput(input, checked, round, result) {
  const nextType = round ? 'radio' : 'checkbox';
  if(input.type !== nextType) input.type = nextType;
  if(input.checked !== checked) input.checked = checked;
  if(result?.correct) input.dataset.correct = '1';
  else delete input.dataset.correct;
  if(result && !result.correct) input.dataset.wrong = '1';
  else delete input.dataset.wrong;
}

function computeOptionResult(state, index, percents) {
  if(!showingResults(state)) return undefined;
  const resultSource = state.results?.results?.[index];
  return {
    chosen: !!state.poll.chosenIndexes?.includes(index),
    correct: !!state.poll.correctIndexes?.includes(index),
    percent: percents[index] || 0,
    voters: resultSource?.voters || 0
  };
}

function patchOptionRow(state, rowState, option, shuffledIndex, percents) {
  const index = initialIndex(state, option);
  const result = computeOptionResult(state, index, percents);
  const hidden = hideResults(state);
  rowState.index = index;
  rowState.shuffledIndex = shuffledIndex;
  rowState.row.dataset.pollOptionIdx = String(index);
  rowState.click.classList.toggle(styles.hovered, state.highlighted.has(index));
  const nextText = option.text?.text || '';
  const nextEntities = option.text?.entities || [];
  if(rowState.text !== nextText || !deepEqual(rowState.entities, nextEntities)) {
    rowState.click.setAttribute('aria-label', nextText);
    rowState.textEl.replaceChildren();
    appendText(rowState.textEl, option.text);
    rowState.text = nextText;
    rowState.entities = nextEntities;
  }
  if(result && !hidden) {
    const percentStr = result.percent + '%';
    if(!rowState.percentEl) {
      rowState.checkInput?.remove();
      rowState.checkInput = undefined;
      rowState.percentEl = element('div', styles.percent);
      rowState.check.append(rowState.percentEl);
    }
    if(rowState.percentEl.textContent !== percentStr) {
      rowState.percentEl.textContent = percentStr;
    }
  } else {
    const checked = result ? result.chosen : state.chosen.has(shuffledIndex);
    const round = !backend.model.poll.isMultipleChoice(state.poll);
    if(!rowState.checkInput) {
      rowState.percentEl?.remove();
      rowState.percentEl = undefined;
      rowState.checkInput = createCheck(checked, round, result);
      rowState.check.append(rowState.checkInput);
    } else {
      updateCheckInput(rowState.checkInput, checked, round, result);
    }
  }
  if(result?.voters) {
    const votersStr = formatNumber(result.voters, 1);
    if(!rowState.statsEl) {
      rowState.statsEl = element('div', styles.labelStats);
      rowState.textEl.after(rowState.statsEl);
    }
    if(rowState.statsEl.textContent !== votersStr) {
      rowState.statsEl.textContent = votersStr;
    }
  } else if(rowState.statsEl) {
    rowState.statsEl.remove();
    rowState.statsEl = undefined;
  }
  if(result && !hidden) {
    if(!rowState.progressEl) {
      rowState.progressEl = element('div', styles.labelProgress);
      rowState.fillEl = element('div', styles.labelProgressFill);
      rowState.progressEl.append(rowState.fillEl);
      rowState.label.append(rowState.progressEl);
    }
    rowState.progressEl.classList.toggle(styles.correct, !!result.correct);
    rowState.progressEl.classList.toggle(styles.wrong, !!(backend.model.poll.isQuiz(state.poll) && !result.correct));
    const progressValue = String(result.percent / 100);
    if(rowState.progressValue !== progressValue) {
      rowState.fillEl.style.setProperty('--progress', progressValue);
      rowState.progressValue = progressValue;
    }
  } else if(rowState.progressEl) {
    rowState.progressEl.remove();
    rowState.progressEl = undefined;
    rowState.fillEl = undefined;
    rowState.progressValue = undefined;
  }
}

function createOptionRow(state, option, shuffledIndex, percents, middleware) {
  const index = initialIndex(state, option);
  const row = element('div', styles.pollOption, option.media && styles.hasMedia);
  const click = element('button', styles.clickableArea);
  click.type = 'button';
  const check = element('div', styles.checkContainer);
  const label = element('div', styles.labelRow);
  const textEl = element('div', styles.labelText);
  label.append(textEl);
  row.append(click, check, element('div', styles.pollOptionSpacerFirst), label);
  if(option.media) {
    const mediaSpacer = element('div', styles.pollOptionSpacerLast);
    const preview = element('div', styles.pollOptionMedia, styles.stripped);
    renderMedia(state, option.media, preview, middleware, state.optionTargets, index);
    row.append(mediaSpacer, preview);
  }
  const rowState = {
    key: optionKey(option),
    media: option.media,
    index,
    shuffledIndex,
    row,
    click,
    check,
    label,
    textEl
  };
  click.addEventListener('click', () => toggleOption(state, rowState.shuffledIndex));
  patchOptionRow(state, rowState, option, shuffledIndex, percents);
  return rowState;
}

function canPatchOptionRowsInPlace(state) {
  if(state.optionRows.length !== state.options.length) return false;
  for(let i = 0; i < state.options.length; ++i) {
    const rowState = state.optionRows[i];
    const option = state.options[i];
    if(rowState.key !== optionKey(option)) return false;
    if(!deepEqual(rowState.media, option.media)) return false;
  }
  return true;
}

function syncOptionRows(state) {
  const percents = showingResults(state) ? getRoundedPercentsFromResults(state.results) : [];
  if(canPatchOptionRowsInPlace(state)) {
    state.options.forEach((option, shuffledIndex) => {
      patchOptionRow(state, state.optionRows[shuffledIndex], option, shuffledIndex, percents);
    });
    return;
  }
  state.optionsHelper.clean();
  state.optionTargets = [];
  state.optionRows.forEach((rowState) => rowState.row.remove());
  const middleware = state.optionsHelper.get();
  const anchor = state.dom.addOptionRow || state.dom.footer;
  const fragment = document.createDocumentFragment();
  state.optionRows = state.options.map((option, shuffledIndex) => {
    const rowState = createOptionRow(state, option, shuffledIndex, percents, middleware);
    fragment.append(rowState.row);
    return rowState;
  });
  anchor.before(fragment);
  rebuildMediaTargets(state);
}

function syncOptionHighlights(state) {
  state.optionRows.forEach((rowState) => {
    rowState.click.classList.toggle(styles.hovered, state.highlighted.has(rowState.index));
  });
}

async function toggleOption(state, index) {
  const restriction = activeRestriction(state);
  if(restriction) {
    showRestriction(state, restriction);
    return;
  }
  if(showingResults(state) || state.pending) return;
  if(!backend.model.poll.isMultipleChoice(state.poll)) {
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
  const indexes = shuffledIndexes.map((index) => initialIndex(state, state.options[index])).filter((index) => index !== -1);
  try {
    await backend.polls.sendVote(makeMessage(state), indexes);
    setRestriction(state);
    state.chosen.clear();
  } catch(error) {
    const restriction = backend.model.poll.parseVoteRestrictionError(error?.type);
    if(!restriction) throw error;
    const value = {restriction, updatedAt: Date.now()};
    setRestriction(state, value);
    backend.polls.setPollVoteRestriction(state.poll.id, restriction);
    showRestriction(state, restriction);
  } finally {
    state.pending = false;
    if(state.middleware()) state.render();
  }
}

function syncAddOption(state) {
  const {dom} = state;
  const shouldShow = !!(backend.model.poll.isOpenAnswers(state.poll) && !showingResults(state) && !activeRestriction(state) && state.options.length < 12);
  if(!shouldShow) {
    if(dom.addOptionRow) {
      dom.addOptionRow.remove();
      dom.addOptionRow = undefined;
      dom.addOptionInput = undefined;
    }
    return;
  }
  if(!dom.addOptionRow) {
    const row = element('div', styles.pollOption, styles.hasMedia, styles.isAddOption, state.isOutgoing ? styles.isOutgoing : styles.isIncoming);
    const check = element('div', styles.checkContainer);
    check.append(Icon('add', styles.addOptionPlus));
    const label = element('div', styles.labelRow);
    const input = document.createElement('input');
    input.className = styles.inputFieldInput;
    input.placeholder = i18n('NewPoll.Option').textContent;
    input.maxLength = 100;
    input.value = state.newOption;
    input.addEventListener('input', () => {
      state.newOption = input.value;
    });
    input.addEventListener('keydown', async(event) => {
      if(event.key !== 'Enter') return;
      event.preventDefault();
      await addOption(state);
    });
    label.append(input);
    row.append(check, element('div', styles.pollOptionSpacerFirst), label);
    dom.footer.before(row);
    dom.addOptionRow = row;
    dom.addOptionInput = input;
  } else if(dom.addOptionInput.value !== state.newOption) {
    dom.addOptionInput.value = state.newOption;
  }
}

async function addOption(state) {
  const text = state.newOption.trim();
  if(!text || state.pending) return;
  state.pending = true;
  state.render();
  try {
    await backend.polls.addPollAnswer({message: makeMessage(state), text: backend.model.entity.createTextWithEntities(text, [])});
    state.newOption = '';
  } catch(error) {
    const restriction = backend.model.poll.parseVoteRestrictionError(error?.type);
    if(!restriction) throw error;
    setRestriction(state, {restriction, updatedAt: Date.now()});
    showRestriction(state, restriction);
  } finally {
    state.pending = false;
    if(state.middleware()) state.render();
  }
}

function syncFooter(state) {
  const {dom} = state;
  const restriction = activeRestriction(state);
  const resultsShown = showingResults(state);
  const canView = !restriction && backend.model.poll.isPublicVoters(state.poll) && resultsShown && !!state.results?.results?.some((result) => result.voters);
  const totalVoters = backend.model.poll.totalVoters(state.results) || 0;
  let modeKey;
  if(canView) modeKey = `view:${totalVoters}`;
  else if(state.chosen.size) modeKey = 'submit';
  else if(resultsShown || restriction) modeKey = `votes:${totalVoters}:${backend.model.poll.isQuiz(state.poll) ? 1 : 0}:${backend.model.poll.isClosed(state.poll) ? 1 : 0}`;
  else modeKey = 'select';

  if(dom.footerModeKey !== modeKey) {
    let labelNode;
    if(canView) labelNode = i18n('Chat.Poll.ViewVotes', [String(totalVoters)]);
    else if(state.chosen.size) labelNode = i18n('Chat.Poll.SubmitVote');
    else if(resultsShown || restriction) labelNode = pollVotes(state.results, state.poll);
    else labelNode = i18n('Chat.Poll.SelectAnOption');
    dom.footerButton.replaceChildren(labelNode);
    dom.footerModeKey = modeKey;
  }
  const clickable = canView || state.chosen.size > 0;
  dom.footerCanView = canView;
  dom.footerButton.disabled = !clickable || state.pending;
  dom.footerButton.classList.toggle(styles.clickable, clickable);
}

function syncCloseTimer(state) {
  const {dom} = state;
  const closeDate = backend.model.poll.closesAt(state.poll);
  if(backend.model.poll.isClosed(state.poll) || !closeDate) {
    self.clearTimeout(state.timerTimeout);
    state.timerTimeout = undefined;
    if(dom.timer) {
      dom.timer.remove();
      dom.timer = undefined;
      dom.timerFormatted = undefined;
    }
    return;
  }
  const remaining = Math.max(0, closeDate - state.serverTimeOffset - Date.now() / 1000);
  if(!remaining) {
    self.clearTimeout(state.timerTimeout);
    state.timerTimeout = undefined;
    if(dom.timer) {
      dom.timer.remove();
      dom.timer = undefined;
      dom.timerFormatted = undefined;
    }
    return;
  }
  const minutes = Math.floor(remaining / 60);
  const seconds = Math.floor(remaining % 60);
  const formatted = `${minutes}:${String(seconds).padStart(2, '0')}`;
  if(!dom.timer) {
    dom.timer = element('div', styles.timer);
    dom.footer.after(dom.timer);
  }
  if(dom.timerFormatted !== formatted) {
    const nextText = i18n('Chat.Poll.EndsIn', [formatted]).textContent;
    if(dom.timer.textContent !== nextText) {
      dom.timer.textContent = nextText;
    }
    dom.timerFormatted = formatted;
  }
  if(remaining < 3660 && !state.timerTimeout) {
    state.timerTimeout = self.setTimeout(() => {
      state.timerTimeout = undefined;
      if(!state.middleware()) return;
      const nextRemaining = Math.max(0, closeDate - state.serverTimeOffset - Date.now() / 1000);
      if(!nextRemaining) {
        syncCloseTimer(state);
        state.render();
      } else {
        syncCloseTimer(state);
      }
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
  const current = state.poll.answers.filter((answer) => backend.model.poll.isPollAnswer(answer));
  if(!state.options.length) {
    state.options = shouldShufflePollOptions(state.poll) ? shufflePollOptions({options: current, userId: backend.session.peekMyId(), pollId: state.poll.id}) : current.slice();
    return;
  }
  const ordered = state.options.filter((option) => current.some((value) => compareUint8Arrays(option.option, value.option)));
  current.forEach((option) => {
    const index = ordered.findIndex((value) => compareUint8Arrays(value.option, option.option));
    if(index === -1) ordered.push(option);
    else ordered[index] = option;
  });
  state.options = ordered;
}

export function createPollMessageContent(options) {
  const listenerSetter = new ListenerSetter();
  const descriptionHelper = getMiddleware();
  const avatarsHelper = getMiddleware();
  const explanationHelper = getMiddleware();
  const optionsHelper = getMiddleware();
  let highlightTimeout;

  const header = element('div', styles.header);
  const titleContainer = element('div', styles.headerTitleContainer);
  const headerTitle = element('div', styles.headerTitle);
  const headerSubtitle = element('div', styles.headerSubtitle);
  const headerTypeEl = element('span');
  headerSubtitle.append(headerTypeEl);
  titleContainer.append(headerTitle, headerSubtitle);
  header.append(titleContainer);

  const footer = element('div', styles.footer);
  const footerButton = element('button', styles.footerButton, options.isOutgoing && styles.outgoing);
  footerButton.type = 'button';
  footer.append(footerButton);

  options.element.className = classNames('poll-message-content', styles.container, options.isOutgoing && styles.outgoing);
  options.element.replaceChildren(header, footer);

  const state = {
    ...options,
    chosen: new Set(),
    explanationOpen: false,
    highlighted: new Set(),
    newOption: '',
    options: [],
    optionRows: [],
    pending: false,
    mediaTargets: [],
    descriptionTargets: [],
    explanationTargets: [],
    optionTargets: [],
    serverTimeOffset: 0,
    descriptionHelper,
    avatarsHelper,
    explanationHelper,
    optionsHelper,
    dom: {
      header,
      headerTitle,
      headerSubtitle,
      headerTypeEl,
      footer,
      footerButton,
      footerCanView: false
    }
  };

  footerButton.addEventListener('click', () => {
    if(state.dom.footerCanView) openPollResults(makeMessage(state));
    else sendVote(state, [...state.chosen]);
  });

  options.middleware.onDestroy(() => {
    self.clearTimeout(highlightTimeout);
    self.clearTimeout(state.restrictionTimeout);
    self.clearTimeout(state.timerTimeout);
    state.confettiController?.dispose();
    listenerSetter.removeAll();
    descriptionHelper.destroy();
    avatarsHelper.destroy();
    explanationHelper.destroy();
    optionsHelper.destroy();
  });

  const render = state.render = () => {
    syncOptions(state);
    syncDescription(state);
    syncHeader(state);
    syncExplanation(state);
    syncOptionRows(state);
    syncAddOption(state);
    syncFooter(state);
    syncCloseTimer(state);
  };

  options.controls.highlightAnswer = (index) => {
    state.highlighted.clear();
    if(typeof index === 'number') state.highlighted.add(index);
    syncOptionHighlights(state);
  };
  options.controls.highlightAnswerWithTimeout = (index, timeout) => {
    self.clearTimeout(highlightTimeout);
    state.highlighted = new Set([index]);
    syncOptionHighlights(state);
    highlightTimeout = self.setTimeout(() => {
      state.highlighted.clear();
      if(options.middleware()) syncOptionHighlights(state);
    }, timeout);
  };

  listenerSetter.own(backend.events.on(BACKEND_EVENTS.POLL_UPDATE, ({poll, results}) => {
    if(poll.id !== state.poll.id) return;
    state.poll = poll;
    state.results = results;
    render();
    if(backend.model.poll.isQuiz(poll) && hasSelectedCorrectAnswers(poll)) showConfetti(state);
  }));
  listenerSetter.own(backend.events.on(BACKEND_EVENTS.POLL_VOTE_RESTRICTION, ({pollId, state: restriction}) => {
    if(pollId !== state.poll.id) return;
    if(setRestriction(state, restriction)) {
      render();
    }
  }));
  backend.polls.getPollVoteRestriction(state.poll.id).then((restriction) => {
    if(!options.middleware()) return;
    if(setRestriction(state, restriction)) {
      render();
    }
  });
  backend.session.getServerTimeOffset().then((offset) => {
    if(!options.middleware()) return;
    if(state.serverTimeOffset === offset) return;
    state.serverTimeOffset = offset;
    if(!backend.model.poll.closesAt(state.poll) || backend.model.poll.isClosed(state.poll)) return;
    syncCloseTimer(state);
  });

  options.controls.openMediaViewer = (index) => {
    const getTarget = (targetIndex) => {
      const target = state.mediaTargets[targetIndex];
      if(!target) return;
      return {
        media: target.media,
        element: target.element.querySelector('.media-video, .media-photo'),
        fromId: backend.model.message.senderPeerId(state.message),
        timestamp: backend.model.message.date(state.message),
        peerId: state.message.peerId,
        mid: backend.model.message.id(state.message)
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
      if(backend.model.media.kind(message.media) !== MediaKind.POLL) return;
      state.message = message;
      state.media = message.media;
      state.poll = message.media.poll;
      state.results = message.media.results;
      render();
    }
  };
}
