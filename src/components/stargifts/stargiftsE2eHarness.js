import {mountVueRegion, VueRegionMode} from '@/vue';
import StarGiftBackdrop from '@components/stargifts/StarGiftBackdrop.vue';
import StarGiftBadge from '@components/stargifts/StarGiftBadge.vue';
import StarGiftTransferPreview from '@components/stargifts/StarGiftTransferPreview.vue';
import StarGiftsGrid from '@components/stargifts/StarGiftsGrid.vue';
import showPriceChangedTooltip from '@components/chat/priceChangedInterceptor/priceChangedTooltip';

function fakeRenderer() {
  return {
    renderSticker() {},
    observeAnimated() {},
    destroy() {}
  };
}

function fakeAvatar() {
  const element = document.createElement('span');
  element.className = 'avatar avatar-e2e';
  return {element, dispose() {}};
}

function mount(component, props) {
  const target = document.createElement('div');
  document.body.append(target);
  const region = mountVueRegion({component, mode: VueRegionMode.PURE_VAPOR, target, props});
  return {target, region};
}

export function mountStarGiftsE2E() {
  document.querySelector('[data-testid="stargifts-e2e"]')?.remove();
  const host = document.createElement('section');
  host.dataset.testid = 'stargifts-e2e';
  document.body.append(host);
  const state = {openCount: 0, resendCount: 0};
  const item = {
    raw: {_ : 'starGiftUnique', num: 42},
    input: {_ : 'inputSavedStarGiftUser', msg_id: 42}
  };
  const gift = {collectibleAttributes: {}, raw: item.raw};
  const mounted = [];
  mounted.push(mount(StarGiftsGrid, {
    items: [item],
    view: 'profile',
    rendererFactory: fakeRenderer,
    avatarFactory: fakeAvatar,
    onClick: () => state.openCount++
  }));
  mounted.push(mount(StarGiftTransferPreview, {
    gift,
    recipient: 42,
    avatarFactory: fakeAvatar
  }));
  mounted.push(mount(StarGiftBackdrop, {}));
  mounted.push(mount(StarGiftBadge, {}));
  mounted.at(-1).target.querySelector('[data-testid="stargift-badge"]').append('Badge');

  const bubbles = document.createElement('div');
  bubbles.dataset.testid = 'price-change-bubbles';
  document.body.append(bubbles);
  const tooltip = showPriceChangedTooltip({
    chat: {bubbles: {container: bubbles}},
    starsAmount: 12,
    onResend: () => state.resendCount++
  });

  host.append(...mounted.map(({target}) => target), bubbles);
  window.__stargiftsE2E = {
    getState: () => ({...state}),
    closeTooltip: () => tooltip.close(),
    unmount: () => {
      tooltip.close();
      mounted.forEach(({region, target}) => {
        region.unmount();
        target.remove();
      });
      bubbles.remove();
      host.remove();
      delete window.__stargiftsE2E;
    }
  };
  return window.__stargiftsE2E;
}
