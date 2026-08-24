import {createTranslationModel, type TranslationModelAdapter, type TranslationPeerSnapshot} from '@components/chat/translationModel';

describe('chat translation model', () => {
  it('keeps the controller actions and visibility state behind the adapter boundary', async() => {
    let snapshot: TranslationPeerSnapshot = {
      peerLanguage: 'es',
      language: 'en',
      enabled: false,
      canTranslate: false,
      shouldShow: true,
      premium: false
    };
    let notify = () => {};
    const setLanguage = vi.fn(async(language: TranslatableLanguageISO) => {
      snapshot = {...snapshot, language};
      notify();
    });
    const setEnabled = vi.fn(async(enabled: boolean) => {
      snapshot = {...snapshot, enabled};
      notify();
    });
    const addDoNotTranslate = vi.fn(async() => {});
    const hidePeer = vi.fn(async() => {});
    const showPremium = vi.fn();
    const adapter: TranslationModelAdapter = {
      getDefaultLanguage: () => 'en',
      createPeerTranslation: (_peerId, onChange) => {
        notify = onChange;
        return {
          getSnapshot: () => snapshot,
          setLanguage,
          setEnabled,
          dispose: vi.fn()
        };
      },
      subscribeLanguage: () => () => {},
      translate: (key, args) => `${key}${args?.length ? `:${args.join(',')}` : ''}`,
      pickLanguage: async() => 'de',
      addDoNotTranslate,
      hidePeer,
      showPremium
    };

    const model = createTranslationModel(adapter);
    model.setPeerId(1 as PeerId);

    expect(model.getState().visible).toBe(true);
    await model.toggleTranslation();
    expect(showPremium).toHaveBeenCalledOnce();

    snapshot = {...snapshot, canTranslate: true, premium: true};
    notify();
    await model.selectLanguage();
    await model.toggleTranslation();
    expect(setLanguage).toHaveBeenCalledWith('de');
    expect(setEnabled).toHaveBeenCalledWith(true);
    expect(model.getState().primaryLabel).toContain('ShowOriginalButton');

    await model.addDoNotTranslate();
    expect(addDoNotTranslate).toHaveBeenCalledWith('es');
    expect(model.getState().visible).toBe(false);

    await model.hide();
    expect(hidePeer).toHaveBeenCalledWith(1 as PeerId);
    model.dispose();
  });
});
