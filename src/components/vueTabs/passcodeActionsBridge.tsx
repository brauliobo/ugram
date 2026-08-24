import {render} from 'solid-js/web';
import SolidJSHotReloadGuardProvider from '@lib/solidjs/hotReloadGuardProvider';
import {usePasscodeActions, type PasscodeActions} from '@lib/passcode/actions';
import type {PasscodeActionsBridge} from '@components/vueTabs/passcodeLockModel';

function ActionProvider(props: {onReady: (actions: PasscodeActions) => void}): null {
  props.onReady(usePasscodeActions());
  return null;
}

export function createPasscodeActionsBridge(): PasscodeActionsBridge {
  const host = document.createElement('div');
  let resolve: (actions: PasscodeActions) => void;
  const ready = new Promise<PasscodeActions>((nextResolve) => {
    resolve = nextResolve;
  });
  const dispose = render(() => (
    <SolidJSHotReloadGuardProvider>
      <ActionProvider onReady={resolve} />
    </SolidJSHotReloadGuardProvider>
  ), host);

  return {ready, dispose};
}
