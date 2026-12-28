import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {afterEach, describe, expect, it, vi} from 'vitest';

vi.mock('@components/animationIntersector', () => ({
  default: {checkAnimations2: vi.fn()}
}));
vi.mock('@components/popups/NativePopup.vue', () => ({default: {}}));

import SidebarSlider, {SliderSuperTab} from '@components/slider';
import appNavigationController from '@components/appNavigationController';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import liteMode from '@helpers/liteMode';

const read = (relativePath) => readFileSync(resolve(process.cwd(), relativePath), 'utf8');

function createTestSlider() {
  const sidebarEl = document.createElement('div');
  const sliderContainer = document.createElement('div');
  sliderContainer.className = 'sidebar-slider';
  const mainTab = document.createElement('div');
  mainTab.className = 'tabs-tab item-main';
  sliderContainer.append(mainTab);
  sidebarEl.append(sliderContainer);

  const onTabsCountChange = vi.fn();
  const slider = new SidebarSlider({
    sidebarEl,
    navigationType: 'left-consistency-test',
    onTabsCountChange
  });

  const makeTab = (name, options = {}) => {
    const tab = Object.create(SliderSuperTab.prototype);
    tab.name = name;
    tab.slider = slider;
    tab.destroyable = options.destroyable ?? true;
    tab.isConfirmationNeededOnClose = options.isConfirmationNeededOnClose;
    tab.container = document.createElement('div');
    tab.container.dataset.tabName = name;
    tab.closeBtn = document.createElement('button');
    tab.onClose = vi.fn();
    tab.onCloseAfterTimeout = vi.fn(() => {
      if(tab.destroyable) {
        slider.deleteTab(tab);
        tab.container.remove();
      }
    });
    slider.addTab(tab);
    return tab;
  };

  return {slider, mainTab, onTabsCountChange, makeTab};
}

afterEach(() => {
  appNavigationController.removeByType('left-consistency-test');
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('Codebase consistency regressions', () => {
  describe('SidebarSlider back button & Settings split-pane stack', () => {
    it('closes a single open tab when its back button is clicked and returns to main view', async() => {
      const {slider, mainTab, makeTab} = createTestSlider();
      const settingsTab = makeTab('settings');

      await slider.selectTab(settingsTab);
      expect(slider.getHistory()).toEqual([settingsTab]);

      settingsTab.closeBtn.click();
      expect(slider.getHistory()).toEqual([]);
      expect(settingsTab.onClose).toHaveBeenCalledTimes(1);
      expect(mainTab.classList.contains('active')).toBe(true);
    });

    it('unwinds open sub-tabs and closes the owning tab when a lower visible tab back button is clicked', async() => {
      const {slider, mainTab, makeTab} = createTestSlider();
      const settingsTab = makeTab('settings');
      const generalTab = makeTab('general');
      const privacyTab = makeTab('privacy');

      await slider.selectTab(settingsTab);
      await slider.selectTab(generalTab);
      await slider.selectTab(privacyTab);
      expect(slider.getHistory()).toEqual([settingsTab, generalTab, privacyTab]);

      // Clicking the back arrow on Settings (visible on the left in split-pane) closes
      // its open detail tabs AND Settings itself instead of leaving Settings open.
      settingsTab.closeBtn.click();
      await vi.waitFor(() => {
        expect(slider.getHistory()).toEqual([]);
      });
      expect(privacyTab.onClose).toHaveBeenCalledTimes(1);
      expect(generalTab.onClose).toHaveBeenCalledTimes(1);
      expect(settingsTab.onClose).toHaveBeenCalledTimes(1);
      expect(mainTab.classList.contains('active')).toBe(true);
    });

    it('respects sub-tab confirmation guards when unwinding from a lower tab back button', async() => {
      const {slider, makeTab} = createTestSlider();
      const settingsTab = makeTab('settings');
      const dirtySubTab = makeTab('dirty', {
        isConfirmationNeededOnClose: () => Promise.reject(new Error('cancelled'))
      });

      await slider.selectTab(settingsTab);
      await slider.selectTab(dirtySubTab);

      settingsTab.closeBtn.click();
      await Promise.resolve();
      await Promise.resolve();

      expect(slider.getHistory()).toEqual([settingsTab, dirtySubTab]);
      expect(settingsTab.onClose).not.toHaveBeenCalled();
    });

    it('closes only the topmost sub-tab when the sub-tab back button is clicked', async() => {
      const {slider, makeTab} = createTestSlider();
      const settingsTab = makeTab('settings');
      const generalTab = makeTab('general');

      await slider.selectTab(settingsTab);
      await slider.selectTab(generalTab);

      generalTab.closeBtn.click();
      expect(slider.getHistory()).toEqual([settingsTab]);
      expect(generalTab.onClose).toHaveBeenCalledTimes(1);
      expect(settingsTab.onClose).not.toHaveBeenCalled();
    });

    it('removes the per-tab close button listener on deleteTab', async() => {
      const {slider, makeTab} = createTestSlider();
      const settingsTab = makeTab('settings');
      const otherTab = makeTab('other');

      await slider.selectTab(settingsTab);
      slider.deleteTab(settingsTab);
      await slider.selectTab(otherTab);

      settingsTab.closeBtn.click();
      expect(slider.getHistory()).toEqual([settingsTab, otherTab]);
    });

    it('replaces sibling settings sub-tabs via prepareSettingsSubTab and clears Electron drag regions on sidebar headers', () => {
      const tabsSource = read('src/components/solidJsTabs/tabs.js');
      const ugramScss = read('src/ugram/scss/ugram.scss');

      expect(tabsSource).toContain('async function prepareSettingsSubTab(fromTab, tabConstructor)');
      expect(tabsSource).toContain('return slider.closeTabsUntilTab(fromTab);');
      expect(ugramScss).toContain('#column-left .sidebar-header .sidebar-close-button');
      expect(ugramScss).toContain('#column-left .sidebar-header .sidebar-close-button *');
      expect(ugramScss).toMatch(/html\.is-ugram-electron-custom-shell\s*\{[\s\S]*?#column-left \.sidebar-header\s*\{\s*-webkit-app-region:\s*no-drag;\s*\}/);
      expect(ugramScss).toMatch(/html\.is-ugram-multimodal\s*\{\s*#column-left \.sidebar-header\s*\{\s*-webkit-app-region:\s*no-drag;\s*\}/);
    });
  });

  describe('StorageQuota .row-grid alignment', () => {
    it('maps .row-title-row, .row-subtitle-row, and .row-midtitle-row onto their grid areas in _row.scss', () => {
      const rowScss = read('src/scss/partials/_row.scss');
      const storageQuotaSource = read('src/components/vueTabs/StorageQuota.vue');

      expect(rowScss).toMatch(/\.row-title,\s*\.row-title-row\s*\{\s*grid-area:\s*title;\s*align-self:\s*flex-end;\s*\}/);
      expect(rowScss).toMatch(/\.row-subtitle,\s*\.row-subtitle-row\s*\{\s*grid-area:\s*subtitle;\s*align-self:\s*flex-start;\s*\}/);
      expect(rowScss).toMatch(/\.row-midtitle,\s*\.row-midtitle-row\s*\{\s*grid-area:\s*midtitle;\s*align-self:\s*flex-start;\s*\}/);
      expect(rowScss).toMatch(/&\.no-subtitle\s*\{[\s\S]*?\.row-title,\s*\.row-title-row\s*\{\s*align-self:\s*unset;\s*\}/);
      expect(storageQuotaSource).toContain('.row.row-grid(data-testid="storage-quota-cached-files")');
      expect(storageQuotaSource).toContain('.row.row-grid(data-testid="storage-quota-stream-chunks")');
    });
  });

  describe('Animation level & liteMode consistency', () => {
    it('zeros --ds-duration-* tokens under animation-level-0 and prefers-reduced-motion', () => {
      const tokensScss = read('src/scss/components/_tokens.scss');
      const ugramScss = read('src/ugram/scss/ugram.scss');

      expect(tokensScss).toMatch(/body\.animation-level-0\s*\{\s*--ds-duration-fast:\s*0ms;\s*--ds-duration-normal:\s*0ms;\s*\}/);
      expect(tokensScss).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*:root\s*\{\s*--ds-duration-fast:\s*0ms;\s*--ds-duration-normal:\s*0ms;\s*\}\s*\}/);
      expect(ugramScss).not.toMatch(/transition:[^;]*\b1[24]0ms\s+ease/);
    });

    it('gates PasscodeInlineSelect and PrivacyMessagesTab animations on liteMode', () => {
      const inlineSelect = read('src/components/vueTabs/PasscodeInlineSelect.vue');
      const privacyMessages = read('src/components/vueTabs/PrivacyMessagesTab.vue');

      expect(inlineSelect).toContain('liteMode.isAvailable(\'animations\')');
      expect(inlineSelect).toContain('stopClipAnimation();');
      expect(privacyMessages).toContain('liteMode.isAvailable(\'animations\')');
    });

    it('closes VuePopupLifecycle without waiting 250ms when animations are disabled', () => {
      vi.useFakeTimers();
      vi.spyOn(liteMode, 'isAvailable').mockReturnValue(false);
      const onCloseAfterTimeout = vi.fn();
      const popup = createVuePopup({navigation: false});
      popup.addEventListener('closeAfterTimeout', onCloseAfterTimeout);
      popup.destroy();

      vi.advanceTimersByTime(0);
      expect(onCloseAfterTimeout).toHaveBeenCalledTimes(1);
    });
  });

  describe('Branding, icons, worker Proxy safety, and cleanup', () => {
    it('points the sidebar version footer to the Ugram repository changelog', () => {
      const sidebarSource = read('src/components/sidebarLeft/index.js');
      expect(sidebarSource).toContain('https://github.com/brauliobo/ugram/blob/master/CHANGELOG.md');
      expect(sidebarSource).not.toContain('morethanwords/tweb');
    });

    it('uses getIconContent(\'close\') in PaymentCardPopup instead of a raw icon codepoint', () => {
      const source = read('src/components/popups/PaymentCardPopup.vue');
      expect(source).toContain('getIconContent(\'close\')');
      expect(source).not.toContain('\\ue8b3');
    });

    it('unwraps reactive props with toRaw before passing objects to worker managers', () => {
      const sellGift = read('src/components/popups/SellStarGiftPopup.vue');
      const emailSetup = read('src/components/popups/EmailSetupPopup.vue');

      expect(sellGift).toContain('updateResalePrice(toRaw(gift.value.input), amount)');
      expect(emailSetup).toContain('sendVerifyEmailCode(toRaw(props.popupProps.purpose), email.value)');
      expect(emailSetup).toContain('verifyEmail(toRaw(props.popupProps.purpose),');
    });

    it('cleans up timers and storage listeners on unmount/destroy', () => {
      expect(read('src/ugram/shellHost.js')).toContain('window.removeEventListener(\'storage\', storageListener)');
      expect(read('src/components/vueTabs/PasscodeEnterPasswordTab.vue')).toContain('window.clearTimeout(focusTimer)');
      expect(read('src/components/vueTabs/AutoDeleteDurationWheel.vue')).toContain('window.clearTimeout(dragResetTimeoutId)');
      expect(read('src/components/vueTabs/SharedFolderPeerRow.vue')).toContain('window.clearTimeout(rejectTimer)');
      expect(read('src/components/popups/EmailSetupPopup.vue')).toContain('window.clearTimeout(focusTimer)');

      for(const file of [
        'src/components/vueTabs/TwoFactorVerificationEnterPasswordTab.vue',
        'src/components/vueTabs/TwoFactorVerificationEmailTab.vue',
        'src/components/vueTabs/TwoFactorVerificationEmailConfirmationTab.vue',
        'src/components/vueTabs/TwoFactorVerificationHintTab.vue',
        'src/components/vueTabs/TwoFactorVerificationReEnterPasswordTab.vue'
      ]) {
        expect(read(file)).toContain('window.clearTimeout(focusTimeout)');
      }
    });
  });
});
