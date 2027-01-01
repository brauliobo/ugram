// must run before any other module — under the preview flag the first swaps
// every DOM timer for worker-driven ones (hidden tabs throttle/freeze timers)
// and spoofs visibility, the second swaps requestAnimationFrame for a timer so
// a non-painting tab still boots
import '@helpers/dom/previewUnfreeze';
import '@helpers/dom/previewRaf';
import {registerProvider} from '@backend';
import {createPageProvider} from '@provider/page';
import {pageHost} from '@/host/page';

export async function startPage(provider = createPageProvider()) {
  registerProvider(provider, {activate: true});
  const page = await provider.start(pageHost);
  const {startApplication} = await import('@/index');
  const start = () => startApplication(page);
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once: true});
  else void start();
}
