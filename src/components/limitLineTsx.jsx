import {createEffect, onCleanup} from 'solid-js';
import createLimitLine from '@components/limitLine';

// Compatibility adapter for the paid-reaction owner. The range, hint geometry,
// and progress rendering live in the neutral DOM factory; this adapter only
// mirrors the legacy reactive prop and lifecycle contract until that owner is
// migrated.
export function LimitLineTsx(props) {
  const line = createLimitLine(props);
  createEffect(() => line.setProgress(props.progress));
  onCleanup(() => line.dispose());
  return line.element;
}
