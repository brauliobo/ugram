import {createComponent} from 'solid-js';
import {render} from 'solid-js/web';
import SolidJSHotReloadGuardProvider from '@lib/solidjs/hotReloadGuardProvider';
import {createPromiseCollector, withPromiseCollectorContext} from '@components/solidJsTabs/promiseCollector';
import {withSuperTabContext} from '@components/solidJsTabs/superTabProvider';

export async function mountSharedMediaLegacy({tab, target}) {
  const {default: Component} = await import('./sharedMedia.jsx');
  const promiseCollector = createPromiseCollector();
  const dispose = withSuperTabContext(tab, () => withPromiseCollectorContext(promiseCollector, () => render(() => createComponent(SolidJSHotReloadGuardProvider, {
    children: () => createComponent(Component, {})
  }), target)));
  await promiseCollector.await();
  return {dispose};
}
