import {oneDayInSeconds} from '@lib/constants';

export const DEFAULT_CREATE_POLL_LIMITS = Object.freeze({
  closePeriodMax: 2628000,
  countriesMax: 12,
  maxDescriptionLength: 1024,
  maxExplanationLength: 200,
  maxOptionLength: 100,
  maxOptions: 12,
  maxQuestionLength: 255
});

let nextPollOptionId = 1;

function emptyOption() {
  return {id: nextPollOptionId++, text: '', entities: []};
}

export function createInitialPollState() {
  return {
    question: '',
    questionEntities: [],
    description: '',
    descriptionEntities: [],
    pollOptions: [emptyOption(), emptyOption()],
    showWhoVoted: true,
    allowMultipleAnswers: true,
    allowAddingOptions: true,
    allowRevoting: true,
    shuffleOptions: true,
    hasCorrectAnswer: false,
    restrictToSubscribers: false,
    limitByCountry: false,
    countriesIso2: [],
    durationLimited: false,
    timeLimit: {type: 'duration', duration: oneDayInSeconds},
    explanation: '',
    explanationEntities: [],
    hideResults: false
  };
}

export function checkOptionHasValue(option) {
  return !!option?.text || !!option?.attachment;
}

function submittedOptions(state) {
  const options = [...state.pollOptions];
  if(options.length && !checkOptionHasValue(options.at(-1))) options.pop();
  return options;
}

export function canSubmitPoll(state, limits = DEFAULT_CREATE_POLL_LIMITS) {
  if(!state.question || state.question.length > limits.maxQuestionLength) return false;
  if(state.description.length > limits.maxDescriptionLength) return false;
  const options = submittedOptions(state);
  if(options.length < 2 || options.some((option) => !option.text)) return false;
  if(options.length > limits.maxOptions) return false;
  if(options.some((option) => option.text.length > limits.maxOptionLength)) return false;
  if(new Set(options.map((option) => option.text)).size !== options.length) return false;
  const attachments = [state.descriptionAttachment, state.explanationAttachment,
    ...options.map((option) => option.attachment)];
  if(attachments.some((attachment) => attachment?.type === 'pending')) return false;
  if(state.hasCorrectAnswer && !options.some((option) => option.checked)) return false;
  return !state.hasCorrectAnswer || state.explanation.length <= limits.maxExplanationLength;
}

function finalizeAttachment(attachment) {
  return !attachment || attachment.type === 'pending' ? undefined : attachment;
}

function finalizeBodyAttachment(attachment) {
  const finalized = finalizeAttachment(attachment);
  return finalized?.type === 'link' ? undefined : finalized;
}

export function getFinalPayload(state, isBroadcast = false) {
  const cloned = structuredClone(state);
  if(isBroadcast) {
    cloned.allowAddingOptions = false;
    cloned.showWhoVoted = false;
  } else {
    cloned.restrictToSubscribers = false;
    cloned.limitByCountry = false;
    cloned.countriesIso2 = [];
  }
  if(!cloned.limitByCountry) cloned.countriesIso2 = [];
  if(cloned.hasCorrectAnswer || !cloned.showWhoVoted) cloned.allowAddingOptions = false;
  if(!cloned.durationLimited) cloned.timeLimit = undefined;
  cloned.pollOptions = submittedOptions(cloned).map(({attachment, id: _id, ...option}) => ({
    ...option,
    attachment: finalizeAttachment(attachment)
  }));
  cloned.descriptionAttachment = finalizeBodyAttachment(cloned.descriptionAttachment);
  cloned.explanationAttachment = finalizeBodyAttachment(cloned.explanationAttachment);
  return cloned;
}

export function hasMeaningfulChanges(state) {
  return state.question !== '' || state.description !== '' || !!state.descriptionAttachment ||
    state.pollOptions.some((option) => option.text !== '' || option.attachment) ||
    state.restrictToSubscribers || state.limitByCountry ||
    (state.hasCorrectAnswer && (state.explanation !== '' || state.explanationAttachment));
}

export class CreatePollModel {
  constructor(options = {}) {
    this.state = options.state || createInitialPollState();
    for(const option of this.state.pollOptions || []) {
      option.id ??= nextPollOptionId++;
    }
    this.limits = {...DEFAULT_CREATE_POLL_LIMITS, ...options.limits};
    this.isBroadcast = !!options.isBroadcast;
    this.supportedMediaTypes = [...(options.supportedMediaTypes || [])];
    this.listeners = new Set();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit() {
    for(const listener of this.listeners) listener(this.state);
  }

  update(patch) {
    Object.assign(this.state, patch);
    this.normalize();
    this.emit();
  }

  updateText(field, value, entities = []) {
    this.update({[field]: value, [`${field}Entities`]: entities});
  }

  updateOption(index, patch) {
    Object.assign(this.state.pollOptions[index], patch);
    if(patch.text === '' && !patch.attachment) this.state.pollOptions[index].attachment = undefined;
    this.normalize();
    this.emit();
  }

  removeOption(index) {
    const minimum = this.state.pollOptions.length <= 2;
    if(minimum) this.state.pollOptions[index] = emptyOption();
    else this.state.pollOptions.splice(index, 1);
    this.normalize();
    this.emit();
  }

  moveOption(index, delta) {
    const next = index + delta;
    const last = this.state.pollOptions.length - 1;
    if(index < 0 || next < 0 || next > last || !checkOptionHasValue(this.state.pollOptions[index]) ||
      !checkOptionHasValue(this.state.pollOptions[next])) return;
    const [option] = this.state.pollOptions.splice(index, 1);
    this.state.pollOptions.splice(next, 0, option);
    this.emit();
  }

  toggle(flag) {
    this.update({[flag]: !this.state[flag]});
  }

  toggleCorrect(index) {
    if(!this.state.hasCorrectAnswer || !checkOptionHasValue(this.state.pollOptions[index])) return;
    if(this.state.allowMultipleAnswers) {
      this.state.pollOptions[index].checked = !this.state.pollOptions[index].checked;
    } else {
      this.state.pollOptions.forEach((option, optionIndex) => option.checked = optionIndex === index);
    }
    this.emit();
  }

  setLimits(limits) {
    Object.assign(this.limits, limits);
    this.normalize();
    this.emit();
  }

  supportsMedia(type, canEncodeVideo = true) {
    if(!this.supportedMediaTypes.includes(type)) return false;
    return !['video', 'gif'].includes(type) || canEncodeVideo;
  }

  normalize() {
    const state = this.state;
    if(!state.allowMultipleAnswers) {
      const first = state.pollOptions.findIndex((option) => option.checked);
      state.pollOptions.forEach((option, index) => option.checked = first !== -1 && index === first);
    }
    if(!state.showWhoVoted || state.hasCorrectAnswer) state.allowAddingOptions = false;
    if(state.hasCorrectAnswer) state.allowRevoting = false;
    while(state.pollOptions.length > this.limits.maxOptions) state.pollOptions.pop();
    if(state.pollOptions.length < 2) state.pollOptions.push(emptyOption());
    if(state.pollOptions.length < this.limits.maxOptions && checkOptionHasValue(state.pollOptions.at(-1))) {
      state.pollOptions.push(emptyOption());
    }
  }

  get canSubmit() {
    return canSubmitPoll(this.state, this.limits);
  }

  payload() {
    return getFinalPayload(this.state, this.isBroadcast);
  }
}
