import { For, Show } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import classNames from '@helpers/string/classNames';
import styles from '@components/genericTable.module.scss';
export default function GenericTable(props) {
    return (<div class={classNames(styles.wrapper, 'no-scrollbar')}>
      <table class={classNames(styles.genericTable, props.bordered && styles.bordered, props.class)}>
        <Show when={props.bordered}>
          <div class={styles.border}/>
        </Show>
        <tbody>
          <For each={props.rows}>{(row, idx) => (<tr class={classNames(styles.genericRow, props.striped && !(idx() % 2) && styles.striped)}>
              <For each={row.cells}>{(cell) => (<Dynamic component={cell.header ? 'th' : 'td'} colSpan={cell.colspan} rowSpan={cell.rowspan} class={classNames(cell.header ? styles.genericHeaderCell : styles.genericCell, cell.alignCenter && styles.cellAlignCenter, cell.alignRight && styles.cellAlignRight, cell.valignMiddle && styles.cellValignMiddle, cell.valignBottom && styles.cellValignBottom)}>
                  {cell.content}
                </Dynamic>)}</For>
            </tr>)}</For>
        </tbody>
      </table>
    </div>);
}
