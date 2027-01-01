import {
  aiEditorComposeCache,
  createAiEditorModel,
  createToneFormModel,
  createViewToneModel,
  getAiToneLimits
} from './model';

const text = {_: 'textWithEntities', text: 'Hello', entities: []};

describe('AI editor model', () => {
  beforeEach(() => aiEditorComposeCache.clear());

  it('composes proofread, translation, emojify and tone requests and reuses cache', async() => {
    const compose = vi.fn(async(args) => ({ok: true, data: {resultText: {...text, text: JSON.stringify(args)}}}));
    const model = createAiEditorModel({text, initialTones: []}, {
      compose,
      getTones: vi.fn(),
      language: 'de'
    });
    await model.selectTab('fix');
    expect(compose).toHaveBeenLastCalledWith({text, proofRead: true});
    await model.selectTab('style');
    await model.toggleEmojify();
    expect(compose).toHaveBeenLastCalledWith({text, toneNameOrId: undefined, emojify: true});
    const tone = {_: 'aiComposeTone', id: 7, title: 'Warm'};
    await model.selectTone(tone);
    expect(compose).toHaveBeenLastCalledWith({text, toneNameOrId: '7', emojify: true});
    await model.selectTab('translate');
    expect(compose).toHaveBeenLastCalledWith({text, translateTo: 'de', emojify: false});
    await model.selectTab('style');
    await model.selectTab('fix');
    expect(compose).toHaveBeenCalledTimes(4);
  });

  it('ignores stale requests and supports generic and premium-flood retry', async() => {
    const pending = [];
    const compose = vi.fn((args) => new Promise((resolve) => pending.push({args, resolve})));
    const model = createAiEditorModel({text, initialTones: []}, {compose, getTones: vi.fn(), language: 'fr'});
    const fix = model.selectTab('fix');
    const translate = model.selectTab('translate');
    pending[0].resolve({ok: true, data: {resultText: {...text, text: 'stale'}}});
    pending[1].resolve({ok: false, isPremiumFlood: true});
    await Promise.all([fix, translate]);
    expect(model.getSnapshot()).toMatchObject({composeError: 'premium-flood', composeStatus: 'error'});
    const retry = model.retryCompose();
    pending[2].resolve({ok: false});
    await retry;
    expect(model.getSnapshot()).toMatchObject({composeError: 'generic', composeStatus: 'error'});
  });

  it('loads initial tones without a request and updates tone ownership', async() => {
    const getTones = vi.fn();
    const first = {_: 'aiComposeTone', id: 1};
    const model = createAiEditorModel({text, initialTones: [first]}, {
      compose: vi.fn(), getTones, language: 'en'
    });
    expect(getTones).not.toHaveBeenCalled();
    const second = {_: 'aiComposeTone', id: 2};
    model.addTone(second);
    model.replaceTone({...second, title: 'Edited'});
    model.removeTone(first);
    expect(model.getSnapshot().tones).toEqual([{...second, title: 'Edited'}]);
  });

  it('retries failed tone loading and ignores work completed after disposal', async() => {
    let resolveCompose;
    const compose = vi.fn(() => new Promise((resolve) => resolveCompose = resolve));
    const getTones = vi.fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce([{_: 'aiComposeTone', id: 4}]);
    const model = createAiEditorModel({text}, {compose, getTones, language: 'en'});
    await vi.waitFor(() => expect(model.getSnapshot().tonesStatus).toBe('error'));
    await model.retryTones();
    expect(model.getSnapshot().tonesStatus).toBe('ready');
    const pending = model.selectTab('fix');
    model.dispose();
    resolveCompose({ok: true, data: {resultText: text}});
    await pending;
    expect(model.getSnapshot().composeStatus).toBe('loading');
  });
});

describe('AI tone models', () => {
  const limits = getAiToneLimits({
    aiToneExamples: 3,
    aiTonePromptLength: 1024,
    aiTonesSaved: 5,
    aiToneTitleLength: 12
  });

  it('enforces create limits, changed edit values and retryable submission', async() => {
    const onSubmit = vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValueOnce(undefined);
    const model = createToneFormModel({limits, onSubmit});
    expect(model.canSubmit()).toBe(false);
    model.update({styleName: 'Warm', instructions: 'Be kind', emojiId: 5});
    expect(model.canSubmit()).toBe(true);
    expect(await model.submit()).toBe(false);
    expect(model.getSnapshot().error).toBe(true);
    expect(await model.submit()).toBe(true);
  });

  it('prevents unchanged edits and duplicate submissions while saving', async() => {
    let resolveSubmit;
    const onSubmit = vi.fn(() => new Promise((resolve) => resolveSubmit = resolve));
    const initialValues = {title: 'Warm', prompt: 'Be kind', emojiId: 5, displayAuthor: true};
    const model = createToneFormModel({initialValues, limits, onSubmit});
    expect(model.canSubmit()).toBe(false);
    model.update({styleName: 'Warmer'});
    const first = model.submit();
    expect(model.canSubmit()).toBe(false);
    expect(await model.submit()).toBe(false);
    resolveSubmit();
    expect(await first).toBe(true);
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it('allows unsaving at the limit, gates new saves and cycles examples', async() => {
    const fetchExample = vi.fn(async(_tone, number) => ({from: {text: `from${number}`}, to: {text: `to${number}`}}));
    const saveTone = vi.fn();
    const tone = {_: 'aiComposeTone', id: 3, pFlags: {}};
    const blocked = createViewToneModel({
      tone, isSaved: false, savedTones: limits.saved, limits, fetchExample, saveTone, deleteTone: vi.fn()
    });
    expect(blocked.canSave()).toBe(false);
    await vi.waitFor(() => expect(blocked.getSnapshot().exampleStatus).toBe('ready'));
    await blocked.anotherExample();
    expect(fetchExample).toHaveBeenLastCalledWith(tone, 1);
    const saved = createViewToneModel({
      tone, isSaved: true, savedTones: limits.saved, limits, fetchExample, saveTone, deleteTone: vi.fn()
    });
    expect(saved.canSave()).toBe(true);
    expect(await saved.submit()).toBe(true);
    expect(saveTone).toHaveBeenCalledWith(tone, true);
  });

  it('deletes creator tones and exposes a retryable example error', async() => {
    const fetchExample = vi.fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({from: text, to: text});
    const deleteTone = vi.fn();
    const tone = {_: 'aiComposeTone', id: 9, pFlags: {creator: true}};
    const model = createViewToneModel({
      tone, isSaved: false, savedTones: limits.saved, limits, fetchExample, saveTone: vi.fn(), deleteTone
    });
    await vi.waitFor(() => expect(model.getSnapshot().exampleStatus).toBe('error'));
    await model.retryExample();
    expect(model.getSnapshot().exampleStatus).toBe('ready');
    expect(await model.submit()).toBe(true);
    expect(deleteTone).toHaveBeenCalledWith(tone);
  });
});
