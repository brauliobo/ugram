var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createSignal, For } from 'solid-js';
import CheckboxFieldTsx from '@components/checkboxFieldTsx';
import RadioField from '@components/radioField';
import Row from '@components/rowTsx';
import Section from '@components/section';
import I18n, { i18n } from '@lib/langPack';
import rootScope from '@lib/rootScope';
import { toastNew } from '@components/toast';
import { useAppSettings } from '@stores/appSettings';
import { joinDeepPath } from '@helpers/object/setDeepProperty';
import { createShadowHideRule, exportShadowHideRules, importShadowHideRules } from '@/ugram/features/shadowHide';
const UX_PRESET_OPTIONS = [
    ['swift', 'Ugram.UX.Preset.Swift'],
    ['tdesktop', 'Ugram.UX.Preset.TDesktop'],
    ['compact', 'Ugram.UX.Preset.Compact'],
    ['touch', 'Ugram.UX.Preset.Touch'],
    ['webk', 'Ugram.UX.Preset.WebK']
];
const UX_DENSITY_OPTIONS = [
    ['balanced', 'Ugram.UX.Density.Balanced'],
    ['compact', 'Ugram.UX.Density.Compact'],
    ['comfortable', 'Ugram.UX.Density.Comfortable']
];
const UX_MOTION_OPTIONS = [
    ['expressive', 'Ugram.UX.Motion.Expressive'],
    ['balanced', 'Ugram.UX.Motion.Balanced'],
    ['reduced', 'Ugram.UX.Motion.Reduced']
];
const FORWARD_OPTIONS = [
    ['default', 'Ugram.MessageTools.Forward.Default'],
    ['hideSender', 'Ugram.MessageTools.Forward.HideSender'],
    ['dropCaptions', 'Ugram.MessageTools.Forward.DropCaptions']
];
const TRANSLATION_OPTIONS = [
    ['telegram', 'Ugram.MessageTools.Translation.Telegram'],
    ['local', 'Ugram.MessageTools.Translation.Local']
];
const RETENTION_OPTIONS = [
    [7, 'Ugram.History.Retention.7'],
    [30, 'Ugram.History.Retention.30'],
    [90, 'Ugram.History.Retention.90']
];
function renderRadioRows(name, path, options) {
    const stateKey = joinDeepPath('settings', 'ugram', ...path);
    return (<form>
      {options.map(([value, langKey]) => {
            const field = new RadioField({ langKey, name, value, stateKey });
            return <Row><Row.RadioField>{field.label}</Row.RadioField></Row>;
        })}
    </form>);
}
const UgramSettings = () => {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t, _u, _v;
    const [appSettings, setAppSettings] = useAppSettings();
    const ugram = () => appSettings.ugram;
    const [draftRule, setDraftRule] = createSignal('');
    const addShadowHideRule = () => {
        var _a, _b;
        const rule = createShadowHideRule(draftRule().trim());
        if (!rule) {
            toastNew({ langPackKey: 'Ugram.Filters.InvalidRule' });
            return;
        }
        setAppSettings('ugram', 'filters', 'rules', [...((_b = (_a = ugram()) === null || _a === void 0 ? void 0 : _a.filters.rules) !== null && _b !== void 0 ? _b : []), rule]);
        setDraftRule('');
    };
    return (<>
      <Section caption="Ugram.Settings.Caption">
        <Row>
          <Row.Title>{i18n('Ugram.Settings.Caption')}</Row.Title>
        </Row>
      </Section>

      <Section name="Ugram.Ghost.Section">
        <Row>
          <Row.CheckboxFieldToggle>
            <CheckboxFieldTsx toggle checked={(_b = (_a = ugram()) === null || _a === void 0 ? void 0 : _a.ghostMode.hideReadReceipts) !== null && _b !== void 0 ? _b : false} onChange={(value) => setAppSettings('ugram', 'ghostMode', 'hideReadReceipts', value)}/>
          </Row.CheckboxFieldToggle>
          <Row.Title>{i18n('Ugram.Ghost.HideReadReceipts')}</Row.Title>
        </Row>
        <Row>
          <Row.CheckboxFieldToggle>
            <CheckboxFieldTsx toggle checked={(_d = (_c = ugram()) === null || _c === void 0 ? void 0 : _c.ghostMode.hideTyping) !== null && _d !== void 0 ? _d : false} onChange={(value) => setAppSettings('ugram', 'ghostMode', 'hideTyping', value)}/>
          </Row.CheckboxFieldToggle>
          <Row.Title>{i18n('Ugram.Ghost.HideTyping')}</Row.Title>
        </Row>
        <Row>
          <Row.CheckboxFieldToggle>
            <CheckboxFieldTsx toggle checked={(_f = (_e = ugram()) === null || _e === void 0 ? void 0 : _e.ghostMode.hideOnline) !== null && _f !== void 0 ? _f : false} onChange={(value) => setAppSettings('ugram', 'ghostMode', 'hideOnline', value)}/>
          </Row.CheckboxFieldToggle>
          <Row.Title>{i18n('Ugram.Ghost.HideOnline')}</Row.Title>
        </Row>
        <Row>
          <Row.CheckboxFieldToggle>
            <CheckboxFieldTsx toggle checked={(_h = (_g = ugram()) === null || _g === void 0 ? void 0 : _g.ghostMode.hideStories) !== null && _h !== void 0 ? _h : false} onChange={(value) => setAppSettings('ugram', 'ghostMode', 'hideStories', value)}/>
          </Row.CheckboxFieldToggle>
          <Row.Title>{i18n('Ugram.Ghost.HideStories')}</Row.Title>
        </Row>
      </Section>

      <Section name="Ugram.History.Section">
        <Row>
          <Row.CheckboxFieldToggle>
            <CheckboxFieldTsx toggle checked={(_k = (_j = ugram()) === null || _j === void 0 ? void 0 : _j.history.keepDeletedMessages) !== null && _k !== void 0 ? _k : false} onChange={(value) => setAppSettings('ugram', 'history', 'keepDeletedMessages', value)}/>
          </Row.CheckboxFieldToggle>
          <Row.Title>{i18n('Ugram.History.KeepDeleted')}</Row.Title>
        </Row>
        <Row>
          <Row.CheckboxFieldToggle>
            <CheckboxFieldTsx toggle checked={(_m = (_l = ugram()) === null || _l === void 0 ? void 0 : _l.history.keepEditHistory) !== null && _m !== void 0 ? _m : false} onChange={(value) => setAppSettings('ugram', 'history', 'keepEditHistory', value)}/>
          </Row.CheckboxFieldToggle>
          <Row.Title>{i18n('Ugram.History.KeepEdits')}</Row.Title>
        </Row>
        <Row>
          <Row.Title>{i18n('Ugram.History.Retention')}</Row.Title>
        </Row>
        <For each={RETENTION_OPTIONS}>{([days, langKey]) => {
            var _a, _b;
            return (<Row>
            <Row.CheckboxFieldToggle>
              <CheckboxFieldTsx toggle checked={((_b = (_a = ugram()) === null || _a === void 0 ? void 0 : _a.history.retentionDays) !== null && _b !== void 0 ? _b : 30) === days} onChange={(value) => value && setAppSettings('ugram', 'history', 'retentionDays', days)}/>
            </Row.CheckboxFieldToggle>
            <Row.Title>{i18n(langKey)}</Row.Title>
          </Row>);
        }}</For>
        <Row clickable={() => rootScope.managers.appUgramManager.clearRecords().then(() => toastNew({ langPackKey: 'Ugram.History.Cleared' }))}>
          <Row.Title>{i18n('Ugram.History.Clear')}</Row.Title>
        </Row>
      </Section>

      <Section name="Ugram.Filters.Section">
        <Row>
          <Row.CheckboxFieldToggle>
            <CheckboxFieldTsx toggle checked={(_p = (_o = ugram()) === null || _o === void 0 ? void 0 : _o.filters.enabled) !== null && _p !== void 0 ? _p : false} onChange={(value) => setAppSettings('ugram', 'filters', 'enabled', value)}/>
          </Row.CheckboxFieldToggle>
          <Row.Title>{i18n('Ugram.Filters.Enabled')}</Row.Title>
        </Row>
        <Row>
          <Row.Title>{i18n('Ugram.Filters.ShadowHide')}</Row.Title>
        </Row>
        <Row>
          <input class="input-field-input" value={draftRule()} placeholder={I18n.format('Ugram.Filters.RulePlaceholder', true)} onInput={(event) => setDraftRule(event.currentTarget.value)}/>
        </Row>
        <Row clickable={addShadowHideRule}>
          <Row.Title>{i18n('Ugram.Filters.AddRule')}</Row.Title>
        </Row>
        <For each={(_r = (_q = ugram()) === null || _q === void 0 ? void 0 : _q.filters.rules) !== null && _r !== void 0 ? _r : []}>{(rule) => (<Row>
            <Row.CheckboxFieldToggle>
              <CheckboxFieldTsx toggle checked={rule.enabled} onChange={(value) => setAppSettings('ugram', 'filters', 'rules', ugram().filters.rules.map((item) => item.id === rule.id ? Object.assign(Object.assign({}, item), { enabled: value }) : item))}/>
            </Row.CheckboxFieldToggle>
            <Row.Title>{rule.pattern}</Row.Title>
          </Row>)}</For>
        <Row clickable={() => {
            var _a;
            const blob = new Blob([exportShadowHideRules((_a = ugram()) === null || _a === void 0 ? void 0 : _a.filters.rules)], { type: 'application/json' });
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
            input.onchange = () => __awaiter(void 0, void 0, void 0, function* () {
                var _a, _b;
                const text = yield ((_b = (_a = input.files) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.text());
                if (!text)
                    return;
                setAppSettings('ugram', 'filters', 'rules', importShadowHideRules(text));
            });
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
            <CheckboxFieldTsx toggle checked={(_t = (_s = ugram()) === null || _s === void 0 ? void 0 : _s.appearance.streamerMode) !== null && _t !== void 0 ? _t : false} onChange={(value) => setAppSettings('ugram', 'appearance', 'streamerMode', value)}/>
          </Row.CheckboxFieldToggle>
          <Row.Title>{i18n('Ugram.StreamerMode.Enabled')}</Row.Title>
        </Row>
        <Row>
          <Row.CheckboxFieldToggle>
            <CheckboxFieldTsx toggle checked={(_v = (_u = ugram()) === null || _u === void 0 ? void 0 : _u.appearance.localVisualExtras) !== null && _v !== void 0 ? _v : false} onChange={(value) => setAppSettings('ugram', 'appearance', 'localVisualExtras', value)}/>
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
    </>);
};
export default UgramSettings;
