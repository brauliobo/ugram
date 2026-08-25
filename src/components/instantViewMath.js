import styles from '@components/instantView.module.scss';
import {hydrateInlineMath, renderLatexInto} from '@components/instantViewMathNative';

export {hydrateInlineMath, renderLatexInto};

export function Latex(props = {}) {
  const element = document.createElement('span');
  element.className = [styles.Latex, props.isBlock && styles.LatexBlock].filter(Boolean).join(' ');
  renderLatexInto(element, props.source || '', props.isBlock);
  return element;
}
