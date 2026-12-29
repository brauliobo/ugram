import {readFileSync} from 'node:fs';
import {compileTemplate, parse} from '@vue/compiler-sfc';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('generic popup Vue boundary', () => {
  it('compiles the native popup and age-verification Pug templates', () => {
    for(const path of ['./NativePopup.vue', './AgeVerificationPopup.vue']) {
      const parsed = parse(read(path), {filename: path});
      expect(parsed.errors).toEqual([]);
      const template = parsed.descriptor.template;
      const compiled = compileTemplate({
        filename: path,
        id: path,
        preprocessLang: template.lang,
        source: template.content
      });
      expect(compiled.errors).toEqual([]);
    }
  });

  it('keeps all five bounded owners on the Vue lifecycle without Solid or imperative popup rendering', () => {
    const owners = [
      './simpleConfirmation.js',
      './deleteDialog.js',
      './mute.js',
      './sendNow.js',
      './ageVerification.js'
    ].map(read).join('\n');
    expect(owners).toContain("from '@components/popups/vuePopupLifecycle'");
    expect(owners).not.toContain('descriptionLangArgs');
    expect(owners).not.toMatch(/solid-js|PopupPeer|RadioFormFromValues|createCommunityAvatarElement|appendSolid|__awaiter/);
  });

  it('centralizes focus, escape, backdrop, pending actions, and responsive geometry in one owner', () => {
    const lifecycle = read('./vuePopupLifecycle.js');
    const component = read('./NativePopup.vue');
    expect(lifecycle).toContain("type: 'popup'");
    expect(lifecycle).toContain('restoreFocus');
    expect(lifecycle).toContain('overlayCounter.isOverlayActive');
    expect(component).toContain("event.key === 'Escape'");
    expect(component).toContain("event.key !== 'Tab'");
    expect(component).toContain('@pointerdown="closeFromBackdrop"');
    expect(component).toContain('aria-modal="true"');
    expect(component).toContain('@media (max-width: bp.$mobile-sm)');
  });
});
