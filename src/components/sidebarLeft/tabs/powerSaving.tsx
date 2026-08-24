import {onMount} from 'solid-js';
import type {StateSettings} from '@config/state';
import flatten from '@helpers/array/flatten';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import {LiteModeKey} from '@helpers/liteMode';
import pause from '@helpers/schedulers/pause';
import CheckboxFields, {CheckboxFieldsField} from '@components/checkboxFields';
import Section from '@components/section';
import {toastNew} from '@components/toast';
import {useAppSettings} from '@stores/appSettings';
import {useSuperTab} from '@components/solidJsTabs/superTabProvider';
import {POWER_SAVING_OPTIONS, PowerSavingOption} from '@components/sidebarLeft/tabs/powerSavingModel';

type PowerSavingCheckboxFieldsField = CheckboxFieldsField & {
  key: LiteModeKey
};

const PowerSaving = () => {
  const [tab] = useSuperTab();
  const [appSettings, setAppSettings] = useAppSettings();

  let formEl!: HTMLFormElement;
  let infoContentEl!: HTMLDivElement;
  let sectionContentEl!: HTMLDivElement;

  onMount(() => {
    tab.container.classList.add('power-saving-container');

    const wrap = (option: PowerSavingOption): PowerSavingCheckboxFieldsField[] => {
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
      if(!created) {
        return;
      }

      const {nodes} = created;
      (idx === 0 ? infoContentEl : sectionContentEl).append(...nodes);
    });

    attachClickEvent(sectionContentEl, () => {
      if(appSettings.liteMode.all) {
        toastNew({langPackKey: 'LiteMode.DisableAlert'});
      }
    }, {listenerSetter: tab.listenerSetter});

    const onAllChange = (disable: boolean) => {
      fields.forEach((field) => {
        if(field.key === 'all') {
          return;
        }

        if(field.nested) {
          checkboxFields.setNestedCounter(field, disable ? 0 : undefined);
        }

        field.checkboxField.input.classList.toggle('is-fake-disabled', disable);
        field.row.toggleDisability(disable);
      });
    };

    tab.listenerSetter.add(formEl)('change', async() => {
      const liteMode: StateSettings['liteMode'] = {} as any;
      fields.forEach((field) => {
        const checked = field.checkboxField.checked;
        liteMode[field.key] = field.key === 'all' ? checked : !checked;
      });

      const wasAll = appSettings.liteMode.all;
      if(wasAll !== liteMode.all) {
        onAllChange(!wasAll);

        if(liteMode.all) {
          await pause(200);
        }
      }

      setAppSettings('liteMode', liteMode);
    });

    onAllChange(appSettings.liteMode.all);
  });

  return (
    <form ref={formEl}>
      <Section caption="LiteMode.Info" contentProps={{ref: (el: HTMLDivElement) => infoContentEl = el}} />
      <Section contentProps={{ref: (el: HTMLDivElement) => sectionContentEl = el}} />
    </form>
  );
};

export default PowerSaving;
