import {i18n} from '@lib/langPack';
import InputField, {InputState} from '@components/inputField';

export const InputFieldTsx = (props = {}) => {
  const InputFieldClass = props.InputFieldClass || InputField;
  const options = {...props};
  delete options.class;
  delete options.value;
  delete options.InputFieldClass;
  delete options.errorLabel;
  delete options.errorLabelOptions;
  delete options.disabled;
  delete options.instanceRef;
  const field = new InputField(options);
  if(props.class) {
    field.container.classList.add(...props.class.split(' ').filter(Boolean));
  }
  if(props.value !== undefined) {
    field.value = props.value;
  }
  if(props.errorLabel !== undefined) {
    field.setError(props.errorLabel, props.errorLabelOptions);
  }
  if(props.label !== undefined && field.label) {
    field.label.replaceChildren(i18n(props.label, props.labelOptions));
  }
  field.input.toggleAttribute('disabled', !!props.disabled);
  props.instanceRef?.(field);
  return field.container;
};

export default InputFieldTsx;
