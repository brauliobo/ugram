import type {JSX} from 'solid-js';

export function Component(props: {label: string}): JSX.Element {
  return <button data-label={props.label}>{props.label}</button>;
}
