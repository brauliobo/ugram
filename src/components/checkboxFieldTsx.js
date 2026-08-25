import CheckboxField from '@components/checkboxField';

export default function CheckboxFieldTsx(props = {}) {
  const signal = props.signal;
  const initialChecked = signal?.[0] ? signal[0]() : props.checked ?? false;
  const field = new CheckboxField({
    text: props.text,
    toggle: props.toggle,
    round: props.round,
    stateKey: props.stateKey,
    checked: initialChecked
  });
  if(props.class) {
    field.label.classList.add(...props.class.split(' ').filter(Boolean));
  }
  field.toggleDisability(!!props.disabled);
  field.input.addEventListener('change', () => {
    const checked = field.input.checked;
    signal?.[1]?.(checked);
    props.onChange?.(checked);
  });
  return field.label;
}
