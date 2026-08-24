import {Component, createMemo} from 'solid-js';

import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import clamp from '@helpers/number/clamp';
import {i18n} from '@lib/langPack';

import styles from '@components/sidebarLeft/tabs/privacy/messages/starsRangeInput.module.scss';
import {
  getStarsRangeState,
  totalStars,
  totalUnits,
  unitsToStars
} from '@components/vueTabs/privacyMessagesModel';


const StarRangeInput: Component<{
  value: number;
  onChange: (value: number) => void;
  startFromZero?: boolean;
}> = (props) => {
  const min = createMemo(() => props.startFromZero ? 0 : 1);

  const rangeState = () => getStarsRangeState(props.value, props.startFromZero);
  const units = () => clamp(rangeState().units, min(), totalUnits);
  const normalizedValue = () => rangeState().normalized;

  const onInput = (e: InputEvent & {currentTarget: HTMLInputElement}) => {
    const clampedValue = clamp(e.currentTarget.valueAsNumber, min(), totalUnits)
    const newValue = Math.round(unitsToStars(clampedValue));

    props.onChange(newValue);
  }

  return (
    <div
      class={styles.Container}
      style={{
        '--normalized': normalizedValue(),
        '--w': normalizedValue() * 100 + '%'
      }}
    >
      <div class={styles.Row}>
        <div class={styles.Limit}>{min()}</div>
        <div class={styles.Value}>{i18n('Stars', [
          numberThousandSplitterForStars(parseInt(props.value.toFixed(0)))
        ])}</div>
        <div class={`${styles.Limit} ${styles.LimitLast}`}>{numberThousandSplitterForStars(totalStars)}</div>
      </div>
      <div class={styles.InputWrapper}>
        <input
          type="range"
          min={min()}
          max={totalUnits}
          step={1}
          value={units()}
          onInput={onInput}
        />
        <div class={styles.Background} />
        <div class={styles.Thumb} />
        <div class={styles.Progress} />
      </div>
    </div>
  );
}

export default StarRangeInput;


/*
// Snippet to adjust stars per unit

let a = [
  [10, 1],
  [10, 2],
  [14, 5],
  [10, 10],
  [12, 25],
  [10, 50],
  [15, 100],
  [20, 250],
  [5, 500]
]

let c = 0;
let tu = 0;
for (const [u, s] of a) {
  c += u * s;
  tu += u;
  console.log('tu, s, c', tu, s, c);
}
*/
