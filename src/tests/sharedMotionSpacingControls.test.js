import {readFileOrBundle} from '@/tests/helpers/readSourceBundle';
const read = (path) => readFileOrBundle(path);
const baseSource = read('src/scss/base.scss');
const tokensSource = read('src/scss/components/_tokens.scss');
const transitionSource = read('src/scss/partials/_transition.scss');
const rowSource = read('src/scss/partials/_row.scss');
const checkboxSource = read('src/scss/partials/_checkbox.scss');
const radioSource = read('src/components/staticRadio.module.scss');
const switchSource = read('src/components/staticSwitch.module.scss');
describe('shared visual contracts', () => {
    it('centralizes faster motion and quarter-rem spacing tokens', () => {
        expect(baseSource).toContain('--motion-easing-standard:');
        expect(baseSource).toContain('--motion-duration-fast: var(--ds-duration-fast);');
        expect(tokensSource).toContain('--ds-duration-fast: 120ms;');
        expect(baseSource).toContain('--motion-duration-standard: var(--ds-duration-normal);');
        expect(tokensSource).toContain('--ds-duration-normal: 140ms;');
        expect(baseSource).toContain('--transition-standard-in-time: var(--motion-duration-standard);');
        expect(baseSource).toContain('--transition-standard-out-time: var(--motion-duration-fast);');
        expect(baseSource).toContain('--spacing-1: var(--ds-space-1);');
        expect(tokensSource).toContain('--ds-space-1: .25rem;');
        expect(baseSource).toContain('--spacing-4: var(--ds-space-4);');
        expect(tokensSource).toContain('--ds-space-4: 1rem;');
        expect(rowSource).toContain('padding-block: var(--spacing-2);');
        expect(rowSource).toContain('padding-inline: var(--spacing-4);');
    });
    it('keeps app and platform reduced-motion paths intact', () => {
        expect(baseSource).toContain('body.animation-level-0 {');
        expect(baseSource).toContain('--motion-duration-standard: 0ms;');
        expect(baseSource).toContain('@media (prefers-reduced-motion: reduce)');
        expect(baseSource).toContain('--motion-duration-emphasis: 0ms;');
        expect(transitionSource).toContain('var(--motion-duration-standard)');
        expect(transitionSource).not.toMatch(/transition:[^;]*(?:\.2s|\.3s|\.4s)/);
    });
    it('gives radios a stable aligned and visible control box', () => {
        expect(checkboxSource).toContain('.radio-field {');
        expect(checkboxSource).toContain('display: flex;');
        expect(checkboxSource).toContain('min-height: var(--control-height-compact);');
        expect(checkboxSource).toContain('display: flex;\n    align-items: center;\n    min-width: 0;');
        expect(checkboxSource).toContain('box-sizing: border-box;');
        expect(checkboxSource).toContain('pointer-events: none;');
        expect(checkboxSource).toContain('[type="radio"]');
        expect(checkboxSource).toContain('opacity: 0;');
        expect(checkboxSource).toContain('z-index: var(--z-below);');
    });
    it('uses the same control contract for standalone radios and switches', () => {
        expect(radioSource).toContain('box-sizing: border-box;');
        expect(radioSource).toContain('flex: 0 0 var(--size);');
        expect(radioSource).toContain('var(--motion-duration-fast)');
        expect(switchSource).toContain('flex: 0 0 var(--switch-width);');
        expect(switchSource).toContain('margin-inline-end: var(--spacing-1);');
        expect(switchSource).toContain('inset-inline-start:');
        expect(switchSource).toContain('var(--motion-easing-emphasized)');
    });
});
