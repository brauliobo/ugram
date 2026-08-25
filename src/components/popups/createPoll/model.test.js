import {CreatePollModel, canSubmitPoll, getFinalPayload} from './model';

function complete(model) {
  model.updateText('question', 'Where?');
  model.updateOption(0, {text: 'Here'});
  model.updateOption(1, {text: 'There'});
}

describe('create poll model', () => {
  test('maintains the trailing option and validates duplicates, pending media, and quiz answers', () => {
    const model = new CreatePollModel();
    complete(model);
    expect(model.state.pollOptions).toHaveLength(3);
    expect(model.canSubmit).toBe(true);
    model.updateOption(1, {text: 'Here'});
    expect(model.canSubmit).toBe(false);
    model.updateOption(1, {text: 'There', attachment: {type: 'pending'}});
    expect(model.canSubmit).toBe(false);
    model.updateOption(1, {attachment: undefined});
    model.toggle('hasCorrectAnswer');
    expect(model.state).toMatchObject({allowAddingOptions: false, allowRevoting: false});
    expect(model.canSubmit).toBe(false);
    model.toggleCorrect(0);
    expect(model.canSubmit).toBe(true);
  });

  test('enforces single-answer correctness without losing the first selected answer', () => {
    const model = new CreatePollModel();
    complete(model);
    model.toggle('hasCorrectAnswer');
    model.toggleCorrect(0);
    model.toggleCorrect(1);
    model.toggle('allowMultipleAnswers');
    expect(model.state.pollOptions.map((option) => !!option.checked)).toEqual([true, false, false]);
    model.toggleCorrect(1);
    expect(model.state.pollOptions.map((option) => !!option.checked)).toEqual([false, true, false]);
  });

  test('serializes applicable flags, duration, and finalized attachments', () => {
    const model = new CreatePollModel({isBroadcast: true});
    complete(model);
    model.update({
      descriptionAttachment: {type: 'link', url: 'https://example.com'},
      durationLimited: true,
      limitByCountry: true,
      countriesIso2: ['BR'],
      restrictToSubscribers: true
    });
    model.updateOption(0, {attachment: {type: 'sticker', docId: '1'}});
    expect(getFinalPayload(model.state, true)).toMatchObject({
      allowAddingOptions: false,
      countriesIso2: ['BR'],
      descriptionAttachment: undefined,
      restrictToSubscribers: true,
      showWhoVoted: false,
      timeLimit: {type: 'duration', duration: 86400}
    });
    expect(canSubmitPoll(model.state, model.limits)).toBe(true);
  });
});
