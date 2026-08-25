import styles from './spinner.module.scss';
import {createSvg} from '@components/sharedMedia/dom';

const size = 24;
const radius = size / 2;

export function Spinner(inProps = {}) {
  const props = {thickness: 1 / radius, ...inProps};
  const strokeWidth = props.thickness * radius;
  const element = createSvg(`<svg class="${styles.spinner}" viewBox="0 0 24 24" width="100" height="100"><circle cx="12" cy="12" r="${radius - strokeWidth - 0.5}" fill="none" stroke="${props.stroke || 'white'}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-dashoffset="0"/></svg>`);
  return element;
}

export class SpinnerElement extends HTMLElement {
  connectedCallback() {
    this.classList.add(styles.container);
    if(!this.firstChild) this.append(Spinner());
  }
}

if(typeof customElements !== 'undefined' && !customElements.get('spinner-element')) {
  customElements.define('spinner-element', SpinnerElement);
}
