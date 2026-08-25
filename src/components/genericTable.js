import classNames from '@helpers/string/classNames';
import styles from '@components/genericTable.module.scss';
import {appendContent} from '@helpers/dom/appendContent';

export default function GenericTable(props = {}) {
  const wrapper = document.createElement('div');
  wrapper.className = classNames(styles.wrapper, 'no-scrollbar');
  const table = document.createElement('table');
  table.className = classNames(styles.genericTable, props.bordered && styles.bordered, props.class);
  if(props.bordered) {
    const border = document.createElement('div');
    border.className = styles.border;
    table.append(border);
  }
  const body = document.createElement('tbody');
  for(const [index, row] of (props.rows || []).entries()) {
    const rowElement = document.createElement('tr');
    rowElement.className = classNames(styles.genericRow, props.striped && !(index % 2) && styles.striped);
    for(const cell of row.cells || []) {
      const cellElement = document.createElement(cell.header ? 'th' : 'td');
      cellElement.className = classNames(cell.header ? styles.genericHeaderCell : styles.genericCell, cell.alignCenter && styles.cellAlignCenter, cell.alignRight && styles.cellAlignRight, cell.valignMiddle && styles.cellValignMiddle, cell.valignBottom && styles.cellValignBottom);
      if(cell.colspan) cellElement.colSpan = cell.colspan;
      if(cell.rowspan) cellElement.rowSpan = cell.rowspan;
      appendContent(cellElement, cell.content);
      rowElement.append(cellElement);
    }
    body.append(rowElement);
  }
  table.append(body);
  wrapper.append(table);
  return wrapper;
}
