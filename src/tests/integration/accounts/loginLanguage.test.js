import {loggedOut} from './signIn';

it('offers to continue in the language of the country, and loads it', async() => {
  const {server, user} = await loggedOut((server) => {
    server.world.suggestedLanguage = 'de';
    server.world.langStrings = {de: {'Login.ContinueOnLanguage': 'Weiter auf Deutsch'}};
  });

  await user.click('[data-testid=auth-language-control]', 'Weiter auf Deutsch');

  await server.request('langpack.getLangPack', (params) => params.lang_code === 'de');
  await user.see('[data-testid=auth-language-control][style*="display: none"]');
});
