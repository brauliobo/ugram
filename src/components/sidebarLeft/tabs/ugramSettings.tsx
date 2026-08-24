import {createSignal, For} from 'solid-js';
import CheckboxFieldTsx from '@components/checkboxFieldTsx';
import RadioField from '@components/radioField';
import Row from '@components/rowTsx';
import Section from '@components/section';
import I18n, {i18n, LangPackKey} from '@lib/langPack';
import rootScope from '@lib/rootScope';
import {toastNew} from '@components/toast';
import {useAppSettings} from '@stores/appSettings';
import {joinDeepPath} from '@helpers/object/setDeepProperty';
import type {UgramForwardMode, UgramTranslationProvider, UgramUXDensity, UgramUXMotion, UgramUXPresetId} from '@config/state';
import {createShadowHideRule, exportShadowHideRules, importShadowHideRules} from '@/ugram/features/shadowHide';

type RadioOption<Value extends string> = [Value, LangPackKey];

const UX_PRESET_OPTIONS: RadioOption<UgramUXPresetId>[] = [
  ['swift', 'Ugram.UX.Preset.Swift'],
  ['tdesktop', 'Ugram.UX.Preset.TDesktop'],
  ['compact', 'Ugram.UX.Preset.Compact'],
  ['touch', 'Ugram.UX.Preset.Touch'],
  ['webk', 'Ugram.UX.Preset.WebK']
];

const UX_DENSITY_OPTIONS: RadioOption<UgramUXDensity>[] = [
  ['balanced', 'Ugram.UX.Density.Balanced'],
  ['compact', 'Ugram.UX.Density.Compact'],
  ['comfortable', 'Ugram.UX.Density.Comfortable']
];

const UX_MOTION_OPTIONS: RadioOption<UgramUXMotion>[] = [
  ['expressive', 'Ugram.UX.Motion.Expressive'],
  ['balanced', 'Ugram.UX.Motion.Balanced'],
  ['reduced', 'Ugram.UX.Motion.Reduced']
];

const FORWARD_OPTIONS: RadioOption<UgramForwardMode>[] = [
  ['default', 'Ugram.MessageTools.Forward.Default'],
  ['hideSender', 'Ugram.MessageTools.Forward.HideSender'],
  ['dropCaptions', 'Ugram.MessageTools.Forward.DropCaptions']
];

const TRANSLATION_OPTIONS: RadioOption<UgramTranslationProvider>[] = [
  ['telegram', 'Ugram.MessageTools.Translation.Telegram'],
  ['local', 'Ugram.MessageTools.Translation.Local']
];

const RETENTION_OPTIONS: Array<[7 | 30 | 90, LangPackKey]> = [
  [7, 'Ugram.History.Retention.7'],
  [30, 'Ugram.History.Retention.30'],
  [90, 'Ugram.History.Retention.90']
];

function renderRadioRows<Value extends string>(name: string, path: string[], options: RadioOption<Value>[]) {
  const stateKey = joinDeepPath('settings', 'ugram', ...path);

  return (
    <form>
      {options.map(([value, langKey]) => {
        const field = new RadioField({langKey, name, value, stateKey});

        return <Row><Row.RadioField>{field.label}</Row.RadioField></Row>;
      })}
    </form>
  );
}

const UgramSettings = () => {
  const [appSettings, setAppSettings] = useAppSettings();
  const ugram = () => appSettings.ugram;
  const [draftRule, setDraftRule] = createSignal('');

  const addShadowHideRule = () => {
    const rule = createShadowHideRule(draftRule().trim());
    if(!rule) {
      toastNew({langPackKey: 'Ugram.Filters.InvalidRule'});
      return;
    }

    setAppSettings('ugram', 'filters', 'rules', [...(ugram()?.filters.rules ?? []), rule]);
    setDraftRule('');
  };

  return (
    <>
      <Section caption="Ugram.Settings.Caption">
        <Row>
          <Row.Title>{i18n('Ugram.Settings.Caption')}</Row.Title>
        </Row>
      </Section>

      <Section name="Ugram.Ghost.Section">
        <Row>
          <Row.CheckboxFieldToggle>
            <CheckboxFieldTsx
              toggle
              checked={ugram()?.ghostMode.hideReadReceipts ?? false}
              onChange={(value) => setAppSettings('ugram', 'ghostMode', 'hideReadReceipts', value)}
            />
          </Row.CheckboxFieldToggle>
          <Row.Title>{i18n('Ugram.Ghost.HideReadReceipts')}</Row.Title>
        </Row>
        <Row>
          <Row.CheckboxFieldToggle>
            <CheckboxFieldTsx
              toggle
              checked={ugram()?.ghostMode.hideTyping ?? false}
              onChange={(value) => setAppSettings('ugram', 'ghostMode', 'hideTyping', value)}
            />
          </Row.CheckboxFieldToggle>
          <Row.Title>{i18n('Ugram.Ghost.HideTyping')}</Row.Title>
        </Row>
        <Row>
          <Row.CheckboxFieldToggle>
            <CheckboxFieldTsx
              toggle
              checked={ugram()?.ghostMode.hideOnline ?? false}
              onChange={(value) => setAppSettings('ugram', 'ghostMode', 'hideOnline', value)}
            />
          </Row.CheckboxFieldToggle>
          <Row.Title>{i18n('Ugram.Ghost.HideOnline')}</Row.Title>
        </Row>
        <Row>
          <Row.CheckboxFieldToggle>
            <CheckboxFieldTsx
              toggle
              checked={ugram()?.ghostMode.hideStories ?? false}
              onChange={(value) => setAppSettings('ugram', 'ghostMode', 'hideStories', value)}
            />
          </Row.CheckboxFieldToggle>
          <Row.Title>{i18n('Ugram.Ghost.HideStories')}</Row.Title>
        </Row>
      </Section>

      <Section name="Ugram.History.Section">
        <Row>
          <Row.CheckboxFieldToggle>
            <CheckboxFieldTsx
              toggle
              checked={ugram()?.history.keepDeletedMessages ?? false}
              onChange={(value) => setAppSettings('ugram', 'history', 'keepDeletedMessages', value)}
            />
          </Row.CheckboxFieldToggle>
          <Row.Title>{i18n('Ugram.History.KeepDeleted')}</Row.Title>
        </Row>
        <Row>
          <Row.CheckboxFieldToggle>
            <CheckboxFieldTsx
              toggle
              checked={ugram()?.history.keepEditHistory ?? false}
              onChange={(value) => setAppSettings('ugram', 'history', 'keepEditHistory', value)}
            />
          </Row.CheckboxFieldToggle>
          <Row.Title>{i18n('Ugram.History.KeepEdits')}</Row.Title>
        </Row>
        <Row>
          <Row.Title>{i18n('Ugram.History.Retention')}</Row.Title>
        </Row>
        <For each={RETENTION_OPTIONS}>{([days, langKey]) => (
          <Row>
            <Row.CheckboxFieldToggle>
              <CheckboxFieldTsx
                toggle
                checked={(ugram()?.history.retentionDays ?? 30) === days}
                onChange={(value) => value && setAppSettings('ugram', 'history', 'retentionDays', days)}
              />
            </Row.CheckboxFieldToggle>
            <Row.Title>{i18n(langKey)}</Row.Title>
          </Row>
        )}</For>
        <Row clickable={() => rootScope.managers.appUgramManager.clearRecords().then(() => toastNew({langPackKey: 'Ugram.History.Cleared'}))}>
          <Row.Title>{i18n('Ugram.History.Clear')}</Row.Title>
        </Row>
      </Section>

      <Section name="Ugram.Filters.Section">
        <Row>
          <Row.CheckboxFieldToggle>
            <CheckboxFieldTsx
              toggle
              checked={ugram()?.filters.enabled ?? false}
              onChange={(value) => setAppSettings('ugram', 'filters', 'enabled', value)}
            />
          </Row.CheckboxFieldToggle>
          <Row.Title>{i18n('Ugram.Filters.Enabled')}</Row.Title>
        </Row>
        <Row>
          <Row.Title>{i18n('Ugram.Filters.ShadowHide')}</Row.Title>
        </Row>
        <Row>
          <input
            class="input-field-input"
            value={draftRule()}
            placeholder={I18n.format('Ugram.Filters.RulePlaceholder', true)}
            onInput={(event) => setDraftRule((event.currentTarget as HTMLInputElement).value)}
          />
        </Row>
        <Row clickable={addShadowHideRule}>
          <Row.Title>{i18n('Ugram.Filters.AddRule')}</Row.Title>
        </Row>
        <For each={ugram()?.filters.rules ?? []}>{(rule) => (
          <Row>
            <Row.CheckboxFieldToggle>
              <CheckboxFieldTsx
                toggle
                checked={rule.enabled}
                onChange={(value) => setAppSettings('ugram', 'filters', 'rules', ugram().filters.rules.map((item) => item.id === rule.id ? {...item, enabled: value} : item))}
              />
            </Row.CheckboxFieldToggle>
            <Row.Title>{rule.pattern}</Row.Title>
          </Row>
        )}</For>
        <Row clickable={() => {
          const blob = new Blob([exportShadowHideRules(ugram()?.filters.rules)], {type: 'application/json'});
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = 'ugram-shadow-hide.json';
          anchor.click();
          URL.revokeObjectURL(url);
        }}>
          <Row.Title>{i18n('Ugram.Filters.Export')}</Row.Title>
        </Row>
        <Row clickable={() => {
          const input = document.createElement('input');
          input.type = 'file';
          input.accept = 'application/json';
          input.onchange = async() => {
            const text = await input.files?.[0]?.text();
            if(!text) return;
            setAppSettings('ugram', 'filters', 'rules', importShadowHideRules(text));
          };
          input.click();
        }}>
          <Row.Title>{i18n('Ugram.Filters.Import')}</Row.Title>
        </Row>
      </Section>

      <Section name="Ugram.MessageTools.Section">
        <Row>
          <Row.Title>{i18n('Ugram.MessageTools.Forward')}</Row.Title>
        </Row>
        {renderRadioRows('ugram-forward-mode', ['messageTools', 'forwardMode'], FORWARD_OPTIONS)}
        <Row>
          <Row.Title>{i18n('Ugram.MessageTools.Translation')}</Row.Title>
        </Row>
        {renderRadioRows('ugram-translation', ['messageTools', 'translationProvider'], TRANSLATION_OPTIONS)}
      </Section>

      <Section name="Ugram.Appearance.Section">
        <Row>
          <Row.CheckboxFieldToggle>
            <CheckboxFieldTsx
              toggle
              checked={ugram()?.appearance.streamerMode ?? false}
              onChange={(value) => setAppSettings('ugram', 'appearance', 'streamerMode', value)}
            />
          </Row.CheckboxFieldToggle>
          <Row.Title>{i18n('Ugram.StreamerMode.Enabled')}</Row.Title>
        </Row>
        <Row>
          <Row.CheckboxFieldToggle>
            <CheckboxFieldTsx
              toggle
              checked={ugram()?.appearance.localVisualExtras ?? false}
              onChange={(value) => setAppSettings('ugram', 'appearance', 'localVisualExtras', value)}
            />
          </Row.CheckboxFieldToggle>
          <Row.Title>{i18n('Ugram.Appearance.EnhancedVisuals')}</Row.Title>
        </Row>
      </Section>

      <Section name="Ugram.UX.Section" caption="Ugram.UX.Caption">
        <Row>
          <Row.Title>{i18n('Ugram.UX.Preset')}</Row.Title>
          <Row.Subtitle>{i18n('Ugram.UX.Preset.Description')}</Row.Subtitle>
        </Row>
        {renderRadioRows('ugram-ux-preset', ['ux', 'preset'], UX_PRESET_OPTIONS)}
      </Section>

      <Section name="Ugram.UX.Density">
        {renderRadioRows('ugram-ux-density', ['ux', 'density'], UX_DENSITY_OPTIONS)}
      </Section>

      <Section name="Ugram.UX.Motion">
        {renderRadioRows('ugram-ux-motion', ['ux', 'motion'], UX_MOTION_OPTIONS)}
      </Section>
    </>
  );
};

export default UgramSettings;
