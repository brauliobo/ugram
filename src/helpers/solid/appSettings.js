import {createRoot} from 'solid-js';
import {createStore} from 'solid-js/store';
import {
  appSettingsSource,
  setAppSettings,
  setAppSettingsSilent
} from '@stores/appSettings';

const cloneSetting = (value) => value && typeof value === 'object' ? structuredClone(value) : value;

const appSettings = createRoot(() => {
  const [settings, setSettings] = createStore(structuredClone(appSettingsSource.get()));
  appSettingsSource.subscribe(({keys, settings: sourceSettings, value}) => {
    if(keys.length) {
      let target = settings;
      let sourceTarget = sourceSettings;
      for(let index = 0; index < keys.length - 1; index++) {
        const key = keys[index];
        sourceTarget = sourceTarget[key];
        if(target[key] === undefined) {
          setSettings(...keys.slice(0, index + 1), cloneSetting(sourceTarget));
          return;
        }
        target = target[key];
      }

      setSettings(...keys, cloneSetting(value));
      return;
    }

    setSettings(structuredClone(value));
  });
  return settings;
});

const useAppSettings = () => [appSettings, setAppSettings];

export {
  appSettings,
  setAppSettings,
  setAppSettingsSilent,
  useAppSettings
};
