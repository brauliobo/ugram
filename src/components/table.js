import {i18n} from '@lib/langPack';
import {NULL_PEER_ID} from '@appManagers/constants';
import classNames from '@helpers/string/classNames';
import styles from '@components/table.module.scss';
import Button from '@components/buttonTsx';
import showTooltip from '@components/tooltip';
import PeerTitle from '@components/peerTitle';
import {appendContent, setElementProps} from '@helpers/dom/appendContent';

const keyCellClass = classNames(styles.cell, styles.key);

export default function Table(props = {}) {
  const table = document.createElement('table');
  table.className = classNames(styles.table, props.boldKey && styles.boldKey, props.class);
  for(const [key, value] of props.content || []) {
    const row = document.createElement('tr');
    row.className = styles.row;
    const keyCell = document.createElement('td');
    keyCell.className = classNames(keyCellClass, props.cellClass, props.keyCellClass);
    appendContent(keyCell, typeof key === 'string' ? i18n(key) : key);
    const valueCell = document.createElement('td');
    valueCell.className = classNames(styles.cell, props.cellClass);
    const valueElement = document.createElement('div');
    valueElement.className = styles.value;
    appendContent(valueElement, value);
    valueCell.append(valueElement);
    row.append(keyCell, valueCell);
    table.append(row);
  }
  if(props.footer) {
    const row = document.createElement('tr');
    row.className = styles.row;
    const cell = document.createElement('td');
    cell.colSpan = 2;
    cell.className = props.footerClass || classNames(styles.cell, props.cellClass);
    appendContent(cell, props.footer);
    row.append(cell);
    table.append(row);
  }
  return table;
}

export function TablePeer(props = {}) {
  const element = document.createElement('div');
  element.className = styles.peer;
  element.addEventListener('click', props.onClick);
  if(props.peerId === NULL_PEER_ID) {
    const anonymous = document.createElement('div');
    anonymous.className = 'popup-star-gift-info-anonymous';
    const image = document.createElement('img');
    image.src = 'assets/img/anon_paid_reaction.png';
    image.alt = 'Anonymous';
    anonymous.append(image);
    element.append(anonymous, i18n('StarGiftHiddenUser'));
  } else {
    const title = new PeerTitle();
    title.update({peerId: props.peerId, dialog: false});
    element.append(title.element);
  }
  return element;
}

export function TableButton(props = {}) {
  return Button({...props, class: classNames(styles.button, props.class)});
}

export function TableButtonWithTooltip(props = {}) {
  const {tooltipClass, tooltipTextElement, ...rest} = props;
  const button = TableButton({...rest, onClick: (event) => {
    props.onClick?.(event);
    if(tooltipTextElement) {
      showTooltip({element: event.currentTarget, vertical: 'top', container: document.body, class: tooltipClass, textElement: tooltipTextElement});
    }
  }});
  setElementProps(button, props, ['tooltipClass', 'tooltipTextElement', 'onClick']);
  return button;
}
