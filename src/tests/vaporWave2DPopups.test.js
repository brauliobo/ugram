import {existsSync, readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {compileScript, compileTemplate, parse} from '@vue/compiler-sfc';
import bigInt from 'big-integer';
import {vi} from 'vitest';

vi.hoisted(() => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({
    matches: false,
    media: '',
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {}
  })));
  vi.stubGlobal('Worker', class Worker {
    addEventListener() {}
    removeEventListener() {}
    postMessage() {}
    terminate() {}
  });
  vi.stubGlobal('SharedWorker', class SharedWorker {
    constructor() {
      this.port = {
        addEventListener() {},
        removeEventListener() {},
        postMessage() {},
        start() {}
      };
    }
    addEventListener() {}
  });
});

import {
  buildStarsOrTonAmount,
  computeAfterCommission,
  formatStarGiftApproxUsd,
  sanitizeStarGiftPriceInput,
  validateStarGiftPrice
} from '@components/popups/floatingStarsBalance';

const popupsDir = resolve(process.cwd(), 'src/components/popups');
const readPopup = (name) => readFileSync(resolve(popupsDir, name), 'utf8');

const WAVE_2D_VUE_FILES = [
  'FloatingStarsBalance.vue',
  'MakePaidPopup.vue',
  'ReassignBoostPopup.vue',
  'StarReactionPopup.vue',
  'BuyResaleGiftPopup.vue',
  'CreateStarGiftOfferPopup.vue',
  'SellStarGiftPopup.vue',
  'TransferStarGiftPopup.vue'
];

const WAVE_2D_JS_FILES = [
  'forward.js',
  'makePaid.js',
  'reassignBoost.js',
  'starReaction.js',
  'floatingStarsBalance.js',
  'buyResaleGift.js',
  'createStarGiftOffer.js',
  'sellStarGift.js',
  'transferStarGift.js'
];

const REMOVED_JSX_FILES = [
  'forward.jsx',
  'makePaid.jsx',
  'reassignBoost.jsx',
  'starReaction.jsx',
  'floatingStarsBalance.jsx',
  'buyResaleGift.jsx',
  'createStarGiftOffer.jsx',
  'sellStarGift.jsx',
  'transferStarGift.jsx'
];

describe('Vue 3.6 Vapor + Pug Wave 2D popups', () => {
  it('deletes every legacy Wave 2D .jsx file', () => {
    for(const file of REMOVED_JSX_FILES) {
      expect(existsSync(resolve(popupsDir, file))).toBe(false);
    }
  });

  it('compiles every Wave 2D SFC in pure Vapor + Pug mode without errors', () => {
    for(const file of WAVE_2D_VUE_FILES) {
      const fullPath = resolve(popupsDir, file);
      const source = readPopup(file);
      expect(source).toContain('<script setup>');
      expect(source).toContain('<template lang="pug">');

      const {descriptor, errors} = parse(source, {filename: fullPath});
      expect(errors).toEqual([]);
      expect(Boolean(descriptor.scriptSetup)).toBe(true);
      expect(descriptor.template?.lang).toBe('pug');

      const script = compileScript(descriptor, {id: file, vapor: true});
      expect(script.content).toContain('__vapor: true');

      const template = compileTemplate({
        filename: fullPath,
        id: file,
        preprocessLang: descriptor.template.lang,
        source: descriptor.template.content,
        vapor: true
      });
      expect(template.errors).toEqual([]);
      expect(template.code).toContain('export function render');
    }
  });

  it('keeps all Wave 2D owners free of Solid, direct app factories, and raw invokeApi calls', () => {
    for(const file of [...WAVE_2D_JS_FILES, ...WAVE_2D_VUE_FILES]) {
      const source = readPopup(file);
      expect(source).not.toMatch(/from\s+['"]solid-js/);
      expect(source).not.toContain('appendSolid');
      expect(source).not.toMatch(/\bcreate(?:Vapor)?App\b/);
      expect(source).not.toContain('vaporInteropPlugin');
      expect(source).not.toMatch(/apiManager\.invokeApi/);
    }
  });

  it('uses only theme CSS variables without hardcoded hex colors or raw font stacks in Wave 2D SFCs', () => {
    for(const file of WAVE_2D_VUE_FILES) {
      const source = readPopup(file);
      const styleMatch = source.match(/<style[^>]*>([\s\S]*?)<\/style>/);
      if(!styleMatch) continue;
      const css = styleMatch[1];
      expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(css).not.toMatch(/font-family\s*:/);
    }
  });

  it('routes all Wave 2D popup owners through pure Vapor mount boundaries', () => {
    for(const file of WAVE_2D_JS_FILES) {
      if(file === 'forward.js') {
        expect(readPopup(file)).toContain('showNativeSharingPickerPopup');
      } else if(file === 'floatingStarsBalance.js') {
        expect(readPopup(file)).toContain('mountVueRegion');
        expect(readPopup(file)).toContain('VueRegionMode.PURE_VAPOR');
      } else {
        expect(readPopup(file)).toContain('createVuePopup');
        expect(readPopup(file)).toContain('VueRegionMode.PURE_VAPOR');
      }
    }
  });

  it('consolidates Star/Gift price sanitization, validation, commission, and USD helpers', () => {
    expect(sanitizeStarGiftPriceInput('12,34.5abc', true)).toBe('12.345');
    expect(sanitizeStarGiftPriceInput('12.34abc', false)).toBe('1234');

    const limits = {
      minStars: 100,
      maxStars: 10000,
      minTon: bigInt('1000000000'),
      maxTon: bigInt('10000000000')
    };
    expect(validateStarGiftPrice('', false, limits)).toBeUndefined();
    expect(validateStarGiftPrice('50', false, limits)).toEqual(['StarGiftMinSellAmountStars', [100]]);
    expect(validateStarGiftPrice('20000', false, limits)).toEqual(['StarGiftMaxSellAmountStars', [10000]]);
    expect(validateStarGiftPrice('500', false, limits)).toBeUndefined();
    expect(validateStarGiftPrice('0.5', true, limits)[0]).toBe('StarGiftMinSellAmountTon');
    expect(validateStarGiftPrice('15', true, limits)[0]).toBe('StarGiftMaxSellAmountTon');
    expect(validateStarGiftPrice('2', true, limits)).toBeUndefined();

    expect(buildStarsOrTonAmount('250', false)).toEqual({_: 'starsAmount', amount: 250, nanos: 0});
    expect(buildStarsOrTonAmount('1.5', true)).toEqual({_: 'starsTonAmount', amount: '1500000000'});

    const appConfig = {
      ton_usd_rate: 5,
      stars_usd_sell_rate_x1000: 1300,
      ton_stargift_resale_commission_permille: 900,
      stars_stargift_resale_commission_permille: 850
    };
    expect(computeAfterCommission('1000', false, appConfig)).toBe(850);
    expect(computeAfterCommission('1000000000', true, appConfig)).toBe('0.9');
    expect(formatStarGiftApproxUsd('10', true, appConfig)).toContain('≈');
  });
});
