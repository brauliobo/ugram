import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {defineVaporComponent} from 'vue';

const mocks = vi.hoisted(() => ({
  animationsEnabled: true,
  reducedMotion: false
}));

vi.mock('@helpers/liteMode', () => ({
  default: {
    isAvailable: (key) => key === 'animations' ? mocks.animationsEnabled : true
  }
}));

vi.mock('@helpers/overlayNavigation', () => ({
  registerOverlayNavigation: vi.fn(() => vi.fn())
}));

import {
  AVATAR_HERO_CLOSE_DURATION_MS,
  AVATAR_HERO_OPEN_DURATION_MS,
  canRunAvatarHeroTransition,
  computeAvatarFlipTransform,
  isRectVisibleInBounds,
  runAvatarHeroFlight
} from '@helpers/dom/avatarHeroTransition';
import {mountOverlayEditModal} from '@components/profile/editModalOverlay';

function makeRect(left, top, width, height) {
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top
  };
}

function createFakeAnimationController() {
  const animations = [];
  const originalAnimate = Element.prototype.animate;
  Element.prototype.animate = vi.fn(function(keyframes, options) {
    let resolveFinished;
    const finished = new Promise((resolve) => {
      resolveFinished = resolve;
    });
    const entry = {
      el: this,
      keyframes,
      options,
      playState: 'running',
      finished,
      finish() {
        if(entry.playState === 'finished' || entry.playState === 'idle') return;
        entry.playState = 'finished';
        resolveFinished(entry);
      },
      cancel: vi.fn(() => {
        entry.playState = 'idle';
        resolveFinished(entry);
      })
    };
    animations.push(entry);
    return entry;
  });
  return {
    animations,
    restore() {
      if(originalAnimate) {
        Element.prototype.animate = originalAnimate;
      } else {
        delete Element.prototype.animate;
      }
    }
  };
}

describe('avatarHeroTransition', () => {
  let animCtl;
  let originalMatchMedia;

  beforeEach(() => {
    mocks.animationsEnabled = true;
    mocks.reducedMotion = false;
    document.body.innerHTML = '';
    originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn((query) => ({
      matches: query.includes('prefers-reduced-motion') ? mocks.reducedMotion : false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false
    }));
    animCtl = createFakeAnimationController();
  });

  afterEach(() => {
    animCtl.restore();
    window.matchMedia = originalMatchMedia;
    document.body.innerHTML = '';
  });

  it('computes FLIP translate3d + scale transform from source to target rect', () => {
    const fromRect = makeRect(20, 12, 42, 42);
    const toRect = makeRect(120, 90, 136, 136);
    const transform = computeAvatarFlipTransform(fromRect, toRect);
    expect(transform).toBe(`translate3d(-100px, -78px, 0) scale(${42 / 136}, ${42 / 136})`);
  });

  it('detects whether a rect intersects visible card bounds', () => {
    const cardBounds = makeRect(100, 80, 420, 600);
    expect(isRectVisibleInBounds(makeRect(240, 100, 136, 136), cardBounds)).toBe(true);
    expect(isRectVisibleInBounds(makeRect(240, -160, 136, 136), cardBounds)).toBe(false);
    expect(isRectVisibleInBounds(makeRect(240, 720, 136, 136), cardBounds)).toBe(false);
  });

  it('runs expanding open flight for photo avatar and restores visibility on finish', async() => {
    const fromEl = document.createElement('div');
    const img = document.createElement('img');
    img.className = 'avatar-photo';
    img.src = 'blob:https://example.test/photo-1';
    fromEl.append(img);

    const toEl = document.createElement('button');
    document.body.append(fromEl, toEl);

    const fromRect = makeRect(16, 10, 42, 42);
    const toRect = makeRect(200, 120, 136, 136);

    const flight = runAvatarHeroFlight({
      fromEl,
      toEl,
      fromRect,
      toRect,
      visualEl: fromEl
    });

    expect(flight).toBeTruthy();
    expect(fromEl.style.visibility).toBe('hidden');
    expect(toEl.style.visibility).toBe('hidden');

    const clone = document.querySelector('[data-testid="avatar-hero-transition"]');
    expect(clone).toBeTruthy();
    expect(clone.style.left).toBe('200px');
    expect(clone.style.top).toBe('120px');
    expect(clone.style.width).toBe('136px');
    expect(clone.style.height).toBe('136px');
    expect(clone.querySelector('img')?.src).toBe('blob:https://example.test/photo-1');

    expect(animCtl.animations).toHaveLength(1);
    expect(animCtl.animations[0].keyframes[0].transform).toBe(computeAvatarFlipTransform(fromRect, toRect));
    expect(animCtl.animations[0].keyframes[1].transform).toBe('translate3d(0, 0, 0) scale(1, 1)');
    expect(animCtl.animations[0].options.duration).toBe(AVATAR_HERO_OPEN_DURATION_MS);

    animCtl.animations[0].finish();
    await flight.finished;

    expect(document.querySelector('[data-testid="avatar-hero-transition"]')).toBeNull();
    expect(fromEl.style.visibility).toBe('');
    expect(toEl.style.visibility).toBe('');
  });

  it('anchors shrinking close flight at the larger rect and falls back to toEl photo if fromEl has none yet', async() => {
    const modalAvatar = document.createElement('button');
    modalAvatar.className = 'profile-avatar-button';

    const topbarAvatar = document.createElement('div');
    const img = document.createElement('img');
    img.className = 'avatar-photo';
    img.src = 'blob:https://example.test/topbar-photo';
    topbarAvatar.append(img);
    document.body.append(modalAvatar, topbarAvatar);

    const fromRect = makeRect(200, 120, 136, 136);
    const toRect = makeRect(16, 10, 42, 42);

    const flight = runAvatarHeroFlight({
      fromEl: modalAvatar,
      toEl: topbarAvatar,
      fromRect,
      toRect,
      visualEl: modalAvatar,
      duration: AVATAR_HERO_CLOSE_DURATION_MS
    });

    expect(flight).toBeTruthy();
    const clone = document.querySelector('[data-testid="avatar-hero-transition"]');
    expect(clone.style.width).toBe('136px');
    expect(clone.style.height).toBe('136px');
    expect(clone.querySelector('img')?.src).toBe('blob:https://example.test/topbar-photo');
    expect(animCtl.animations[0].keyframes[0].transform).toBe('translate3d(0, 0, 0) scale(1, 1)');
    expect(animCtl.animations[0].keyframes[1].transform).toBe(computeAvatarFlipTransform(toRect, fromRect));

    animCtl.animations[0].finish();
    await flight.finished;
    expect(modalAvatar.style.visibility).toBe('');
    expect(topbarAvatar.style.visibility).toBe('');
  });

  it('clones non-photo initials avatar with scaled --size and --multiplier and cleans up on cancel', () => {
    const fromEl = document.createElement('div');
    fromEl.className = 'avatar-like avatar-gradient avatar-42';
    fromEl.dataset.color = 'blue';
    fromEl.textContent = 'MB';

    const toEl = document.createElement('button');
    document.body.append(fromEl, toEl);

    const flight = runAvatarHeroFlight({
      fromEl,
      toEl,
      fromRect: makeRect(20, 10, 42, 42),
      toRect: makeRect(220, 100, 136, 136)
    });

    const clone = document.querySelector('[data-testid="avatar-hero-transition"]');
    const inner = clone.firstElementChild;
    expect(inner.textContent).toBe('MB');
    expect(inner.style.getPropertyValue('--size')).toBe('136px');
    expect(Number(inner.style.getPropertyValue('--multiplier'))).toBeCloseTo(54 / 136, 4);

    flight.cancel();
    expect(document.querySelector('[data-testid="avatar-hero-transition"]')).toBeNull();
    expect(fromEl.style.visibility).toBe('');
    expect(toEl.style.visibility).toBe('');
  });

  it('respects liteMode animations flag and prefers-reduced-motion', () => {
    expect(canRunAvatarHeroTransition()).toBe(true);

    mocks.animationsEnabled = false;
    expect(canRunAvatarHeroTransition()).toBe(false);

    mocks.animationsEnabled = true;
    mocks.reducedMotion = true;
    expect(canRunAvatarHeroTransition()).toBe(false);
  });

  it('animates modal open and reverse close flights in mountOverlayEditModal and handles immediate close', async() => {
    const sourceAvatar = document.createElement('div');
    sourceAvatar.className = 'person-avatar avatar-like avatar-gradient';
    sourceAvatar.textContent = 'AL';
    sourceAvatar.getBoundingClientRect = () => makeRect(64, 12, 42, 42);
    document.body.append(sourceAvatar);

    const FakeModal = defineVaporComponent({
      name: 'FakeHeroModal',
      setup() {
        const backdrop = document.createElement('div');
        backdrop.className = 'edit-modal-backdrop';
        const card = document.createElement('div');
        card.className = 'edit-modal-card';
        const avatarBtn = document.createElement('button');
        avatarBtn.className = 'profile-avatar-button';
        avatarBtn.textContent = 'AL';
        card.append(avatarBtn);
        backdrop.append(card);
        return backdrop;
      }
    });

    const origGetRect = HTMLElement.prototype.getBoundingClientRect;
    const rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function() {
      if(this === sourceAvatar) return makeRect(64, 12, 42, 42);
      if(this.classList?.contains('profile-avatar-button')) return makeRect(320, 120, 136, 136);
      if(this.classList?.contains('edit-modal-card')) return makeRect(180, 60, 420, 600);
      return origGetRect.call(this);
    });

    try {
      const handle = mountOverlayEditModal({
        component: FakeModal,
        owner: 'test-hero-modal',
        sourceAvatarEl: sourceAvatar,
        targetAvatarSelector: '.profile-avatar-button',
        createProps: ({close}) => ({onClose: close})
      });

      // Open transition created clone + backdrop + card animations synchronously
      expect(document.querySelector('[data-testid="avatar-hero-transition"]')).toBeTruthy();
      expect(sourceAvatar.style.visibility).toBe('hidden');
      expect(animCtl.animations.length).toBe(3);

      // Finish open animations
      animCtl.animations.forEach((a) => a.finish());
      await Promise.resolve();
      await Promise.resolve();
      expect(document.querySelector('[data-testid="avatar-hero-transition"]')).toBeNull();
      expect(sourceAvatar.style.visibility).toBe('');

      // Normal close triggers reverse hero flight + surface fade-out
      handle.close();
      expect(document.querySelector('[data-testid="avatar-hero-transition"]')).toBeTruthy();
      expect(document.querySelector('[data-vue-mount-owner="test-hero-modal"]')).toBeTruthy();
      expect(animCtl.animations.length).toBe(6);

      // Finish close animations -> host unmounted & visibility restored
      animCtl.animations.slice(3).forEach((a) => a.finish());
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(document.querySelector('[data-vue-mount-owner="test-hero-modal"]')).toBeNull();
      expect(document.querySelector('[data-testid="avatar-hero-transition"]')).toBeNull();
      expect(sourceAvatar.style.visibility).toBe('');

      // Second open + immediate close cancels open flight synchronously
      const handle2 = mountOverlayEditModal({
        component: FakeModal,
        owner: 'test-hero-modal-2',
        sourceAvatarEl: sourceAvatar,
        targetAvatarSelector: '.profile-avatar-button',
        createProps: ({close}) => ({onClose: close})
      });
      expect(document.querySelector('[data-testid="avatar-hero-transition"]')).toBeTruthy();

      handle2.close({immediate: true});
      expect(document.querySelector('[data-vue-mount-owner="test-hero-modal-2"]')).toBeNull();
      expect(document.querySelector('[data-testid="avatar-hero-transition"]')).toBeNull();
      expect(sourceAvatar.style.visibility).toBe('');
    } finally {
      rectSpy.mockRestore();
    }
  });

  it('skips reverse avatar flight when modal avatar is scrolled out of card bounds while still fading out', async() => {
    const sourceAvatar = document.createElement('div');
    sourceAvatar.className = 'person-avatar avatar-like';
    sourceAvatar.textContent = 'SC';
    document.body.append(sourceAvatar);

    const FakeModal = defineVaporComponent({
      name: 'FakeScrolledModal',
      setup() {
        const backdrop = document.createElement('div');
        backdrop.className = 'edit-modal-backdrop';
        const card = document.createElement('div');
        card.className = 'edit-modal-card';
        const avatarBtn = document.createElement('button');
        avatarBtn.className = 'profile-avatar-button';
        avatarBtn.textContent = 'SC';
        card.append(avatarBtn);
        backdrop.append(card);
        return backdrop;
      }
    });

    let scrolledAway = false;
    const origGetRect = HTMLElement.prototype.getBoundingClientRect;
    const rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function() {
      if(this === sourceAvatar) return makeRect(64, 12, 42, 42);
      if(this.classList?.contains('profile-avatar-button')) {
        return scrolledAway ? makeRect(320, -200, 136, 136) : makeRect(320, 120, 136, 136);
      }
      if(this.classList?.contains('edit-modal-card')) return makeRect(180, 60, 420, 600);
      return origGetRect.call(this);
    });

    try {
      const handle = mountOverlayEditModal({
        component: FakeModal,
        owner: 'test-scrolled-modal',
        sourceAvatarEl: sourceAvatar,
        targetAvatarSelector: '.profile-avatar-button',
        createProps: ({close}) => ({onClose: close})
      });

      animCtl.animations.forEach((a) => a.finish());
      await new Promise((resolve) => setTimeout(resolve, 0));

      scrolledAway = true;
      handle.close();

      // No hero avatar clone created, only backdrop + card fade-out animations
      expect(document.querySelector('[data-testid="avatar-hero-transition"]')).toBeNull();
      expect(animCtl.animations.length).toBe(5);

      animCtl.animations.slice(3).forEach((a) => a.finish());
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(document.querySelector('[data-vue-mount-owner="test-scrolled-modal"]')).toBeNull();
    } finally {
      rectSpy.mockRestore();
    }
  });
});
