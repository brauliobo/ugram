import detectLanguage from '@lib/tinyld/detect';
import {useAppSettings} from '@stores/appSettings';
import {useAvailability} from '@stores/sessionConfig';

export default async function detectLanguageForTranslation(text) {
  const [appSettings] = useAppSettings();
  const availability = useAvailability();
  if(!text || !appSettings.translations.showInMenu || !availability().manualTranslate) {
    return;
  }
  const language = await detectLanguage(text);
  if(!appSettings.translations.doNotTranslate.includes(language)) {
    return language;
  }
}
