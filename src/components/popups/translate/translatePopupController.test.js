import {createTranslatePopupModel} from './translatePopupController';
import {mockBackend} from '@/tests/helpers/mockBackend';

vi.mock('@hooks/usePeerTranslation', () => ({
  default: () => ({
    language: () => 'en',
    setLanguage: vi.fn(async() => undefined),
    subscribe: () => () => undefined
  })
}));

vi.mock('@/vue/adapters', () => ({
  createI18nAdapter: () => ({
    getSnapshot: () => ({normalizedLanguageCode: 'en'}),
    t: key => key,
    subscribe: () => () => undefined
  })
}));

describe('translate popup controller', () => {
  it('translates message sources and changes language without popup-owned Solid state', async() => {
    const translateText = vi.fn(async(args) => ({_: 'textWithEntities', text: `translated:${args.lang}`, entities: []}));
    const model = createTranslatePopupModel({
      detectedLanguage: 'pt',
      message: {mid: 8, peerId: 12, message: 'Olá', totalEntities: []},
      peerId: 12
    }, ((__m) => { mockBackend({translations: {...__m.appTranslationsManager}}); return __m; })({appTranslationsManager: {translateText}}));
    await model.translate();
    expect(translateText).toHaveBeenCalledWith({mid: 8, peerId: 12, lang: 'en'});
    expect(model.getSnapshot().translation.text).toBe('translated:en');
    await model.selectLanguage('de');
    expect(translateText).toHaveBeenLastCalledWith({mid: 8, peerId: 12, lang: 'de'});
    model.dispose();
  });

  it('publishes loading and error states and disposes subscriptions', async() => {
    const listeners = [];
    const model = createTranslatePopupModel({textWithEntities: {text: 'Hello', entities: []}}, ((__m) => { mockBackend({translations: {...__m.appTranslationsManager}}); return __m; })({
      appTranslationsManager: {translateText: vi.fn(async() => { throw new Error('offline'); })}
    }));
    const unsubscribe = model.subscribe(snapshot => listeners.push(snapshot));
    await model.translate();
    expect(listeners.some(snapshot => snapshot.loading)).toBe(true);
    expect(model.getSnapshot().error.message).toBe('offline');
    unsubscribe();
    model.dispose();
  });
});
