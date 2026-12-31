import {nextTick} from 'vue';
import {mountVueRegion} from '@/vue';
import I18n from '@lib/langPack';
import AuthLanguageButton from '@/vue/auth/AuthLanguageButton.vue';
import {mockBackend} from '@/tests/helpers/mockBackend';

async function flush() {
  await nextTick();
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('AuthLanguageButton backend contract calls', () => {
  it('loads suggested language strings via backend.settings.getLangStrings', async() => {
    const getSuggestedLanguageCode = vi.fn(async() => 'pt-br');
    const getLangStrings = vi.fn(async() => [{
      _: 'langPackString',
      key: 'Login.ContinueOnLanguage',
      value: 'Continuar em Português'
    }]);
    const prevLang = I18n.strings.get('Login.ContinueOnLanguage');
    I18n.strings.set('Login.ContinueOnLanguage', {
      _: 'langPackString',
      key: 'Login.ContinueOnLanguage',
      value: 'Continue in English'
    });
    vi.spyOn(I18n, 'getLastRequestedLangCode').mockReturnValue('en');
    vi.spyOn(I18n, 'getCacheLangPackAndApply').mockResolvedValue(undefined);
    mockBackend({
      account: {getSuggestedLanguageCode},
      settings: {getLangStrings}
    });

    const host = document.createElement('div');
    document.body.append(host);
    const handle = mountVueRegion({
      component: AuthLanguageButton,
      props: {},
      target: host
    });

    try {
      await flush();
      expect(getSuggestedLanguageCode).toHaveBeenCalledTimes(1);
      expect(getLangStrings).toHaveBeenCalledWith('pt-br', ['Login.ContinueOnLanguage']);
      const button = host.querySelector('[data-testid="auth-language-control"]');
      expect(button?.textContent).toContain('Continuar em Português');
    } finally {
      if(prevLang) I18n.strings.set('Login.ContinueOnLanguage', prevLang);
      else I18n.strings.delete('Login.ContinueOnLanguage');
      handle.unmount();
      host.remove();
      vi.restoreAllMocks();
    }
  });
});
