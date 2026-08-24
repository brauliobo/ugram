var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { onMount } from 'solid-js';
import flatten from '@helpers/array/flatten';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import pause from '@helpers/schedulers/pause';
import CheckboxFields from '@components/checkboxFields';
import Section from '@components/section';
import { toastNew } from '@components/toast';
import { useAppSettings } from '@stores/appSettings';
import { useSuperTab } from '@components/solidJsTabs/superTabProvider';
import { POWER_SAVING_OPTIONS } from '@components/sidebarLeft/tabs/powerSavingModel';
const PowerSaving = () => {
    const [tab] = useSuperTab();
    const [appSettings, setAppSettings] = useAppSettings();
    let formEl;
    let infoContentEl;
    let sectionContentEl;
    onMount(() => {
        tab.container.classList.add('power-saving-container');
        const wrap = (option) => {
            const mainKey = option.key;
            const nested = option.nested ? flatten(option.nested.map(wrap)) : undefined;
            const value = appSettings.liteMode[mainKey];
            return [{
                    key: mainKey,
                    text: option.label,
                    checked: mainKey === 'all' ? value : !value,
                    nested: nested,
                    name: 'power-saving-' + mainKey
                }, ...(nested || [])];
        };
        const fields = flatten(POWER_SAVING_OPTIONS.map(wrap));
        const checkboxFields = new CheckboxFields({
            fields: fields,
            listenerSetter: tab.listenerSetter
        });
        fields.forEach((field, idx) => {
            const created = checkboxFields.createField(field);
            if (!created) {
                return;
            }
            const { nodes } = created;
            (idx === 0 ? infoContentEl : sectionContentEl).append(...nodes);
        });
        attachClickEvent(sectionContentEl, () => {
            if (appSettings.liteMode.all) {
                toastNew({ langPackKey: 'LiteMode.DisableAlert' });
            }
        }, { listenerSetter: tab.listenerSetter });
        const onAllChange = (disable) => {
            fields.forEach((field) => {
                if (field.key === 'all') {
                    return;
                }
                if (field.nested) {
                    checkboxFields.setNestedCounter(field, disable ? 0 : undefined);
                }
                field.checkboxField.input.classList.toggle('is-fake-disabled', disable);
                field.row.toggleDisability(disable);
            });
        };
        tab.listenerSetter.add(formEl)('change', () => __awaiter(void 0, void 0, void 0, function* () {
            const liteMode = {};
            fields.forEach((field) => {
                const checked = field.checkboxField.checked;
                liteMode[field.key] = field.key === 'all' ? checked : !checked;
            });
            const wasAll = appSettings.liteMode.all;
            if (wasAll !== liteMode.all) {
                onAllChange(!wasAll);
                if (liteMode.all) {
                    yield pause(200);
                }
            }
            setAppSettings('liteMode', liteMode);
        }));
        onAllChange(appSettings.liteMode.all);
    });
    return (<form ref={formEl}>
      <Section caption="LiteMode.Info" contentProps={{ ref: (el) => infoContentEl = el }}/>
      <Section contentProps={{ ref: (el) => sectionContentEl = el }}/>
    </form>);
};
export default PowerSaving;
