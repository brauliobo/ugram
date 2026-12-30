import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {compileTemplate, parse} from '@vue/compiler-sfc';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {nextTick, ref} from 'vue';
import {mountVueRegion, VueRegionMode} from '@/vue';
import Badge from '@/vue/common/display/Badge.vue';
import Switch from '@/vue/common/inputs/Switch.vue';
import TogglePill from '@/vue/common/buttons/TogglePill.vue';

describe('Design System Pure Vapor primitives', () => {
  const handles = [];

  afterEach(() => {
    while(handles.length) {
      try {
        handles.pop().unmount();
      } catch(err) {}
    }
    document.body.replaceChildren();
  });

  function mount(component, props = {}) {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const handle = mountVueRegion({
      component,
      target: host,
      mode: VueRegionMode.PURE_VAPOR,
      props
    });
    handles.push(handle);
    return {host, handle};
  }

  it('compiles TogglePill, Switch, and Badge cleanly in Pure Vapor + Pug mode', () => {
    const files = [
      'src/vue/common/buttons/TogglePill.vue',
      'src/vue/common/inputs/Switch.vue',
      'src/vue/common/display/Badge.vue'
    ];
    for(const rel of files) {
      const abs = resolve(process.cwd(), rel);
      const source = readFileSync(abs, 'utf8');
      const {descriptor, errors} = parse(source, {filename: abs});
      expect(errors, rel).toEqual([]);
      expect(Boolean(descriptor.scriptSetup), rel).toBe(true);
      expect(descriptor.template?.lang, rel).toBe('pug');
      const compiled = compileTemplate({
        filename: abs,
        id: rel,
        preprocessLang: 'pug',
        preprocessOptions: {doctype: 'html'},
        source: descriptor.template.content,
        vapor: true
      });
      expect(compiled.errors, rel).toEqual([]);
    }
  });

  it('mounts TogglePill in toggle, removable chip, and tab modes with proper ARIA and events', async() => {
    const active = ref(false);
    const onClick = vi.fn(() => {
      active.value = !active.value;
    });

    const {host} = mount(TogglePill, {
      label: 'Hide Sender',
      icon: 'user',
      activeIcon: 'check',
      get active() {
        return active.value;
      },
      testId: 'pill-toggle',
      onClick
    });
    await nextTick();

    const btn = host.querySelector('[data-testid="pill-toggle"]');
    expect(btn).not.toBeNull();
    expect(btn.tagName).toBe('BUTTON');
    expect(btn.classList.contains('ds-pill')).toBe(true);
    expect(btn.classList.contains('ds-pill--surface')).toBe(true);
    expect(btn.classList.contains('is-active')).toBe(false);
    expect(btn.getAttribute('aria-pressed')).toBe('false');
    expect(btn.textContent).toContain('Hide Sender');

    btn.click();
    await nextTick();
    expect(onClick).toHaveBeenCalledTimes(1);

    // Removable chip renders non-button root with inner remove button
    const onRemove = vi.fn();
    const {host: chipHost} = mount(TogglePill, {
      label: 'Memes Channel',
      variant: 'subtle',
      size: 'sm',
      removable: true,
      testId: 'pill-chip',
      removeTestId: 'pill-chip-remove',
      onRemove
    });
    await nextTick();

    const chip = chipHost.querySelector('[data-testid="pill-chip"]');
    expect(chip).not.toBeNull();
    expect(chip.tagName).toBe('SPAN');
    expect(chip.classList.contains('ds-pill--subtle')).toBe(true);
    expect(chip.classList.contains('ds-pill--sm')).toBe(true);
    const removeBtn = chip.querySelector('[data-testid="pill-chip-remove"]');
    expect(removeBtn).not.toBeNull();
    expect(removeBtn.getAttribute('aria-label')).toBe('Remove Memes Channel');
    removeBtn.click();
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('mounts Switch with role="switch", aria-checked, label, and change emission', async() => {
    const onChange = vi.fn();
    const {host} = mount(Switch, {
      checked: true,
      label: 'Media only',
      testId: 'media-switch',
      onChange
    });
    await nextTick();

    const sw = host.querySelector('[data-testid="media-switch"]');
    expect(sw).not.toBeNull();
    expect(sw.getAttribute('role')).toBe('switch');
    expect(sw.getAttribute('aria-checked')).toBe('true');
    expect(sw.classList.contains('ds-switch')).toBe(true);
    expect(sw.classList.contains('is-checked')).toBe(true);
    expect(sw.querySelector('.ds-switch__track')).not.toBeNull();
    expect(sw.querySelector('.ds-switch__thumb')).not.toBeNull();
    expect(sw.textContent).toContain('Media only');

    sw.click();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0]).toBe(false);

    // Disabled switch ignores clicks
    const disabledChange = vi.fn();
    const {host: disabledHost} = mount(Switch, {
      checked: false,
      disabled: true,
      ariaLabel: 'Disabled toggle',
      testId: 'disabled-switch',
      onChange: disabledChange
    });
    await nextTick();
    const disabledBtn = disabledHost.querySelector('[data-testid="disabled-switch"]');
    expect(disabledBtn.disabled).toBe(true);
    disabledBtn.click();
    expect(disabledChange).not.toHaveBeenCalled();
  });

  it('mounts Badge with tone classes and compact sizing', async() => {
    const {host} = mount(Badge, {
      text: 'Succeeded',
      tone: 'success',
      compact: true,
      testId: 'status-badge'
    });
    await nextTick();

    const badge = host.querySelector('[data-testid="status-badge"]');
    expect(badge).not.toBeNull();
    expect(badge.classList.contains('ds-badge')).toBe(true);
    expect(badge.classList.contains('ds-badge--success')).toBe(true);
    expect(badge.classList.contains('ds-badge--compact')).toBe(true);
    expect(badge.textContent.trim()).toBe('Succeeded');
  });

  it('defines opaque elevated hover tokens and wires _primitives.scss into both style.scss and shellHost.js', () => {
    const tokens = readFileSync(resolve(process.cwd(), 'src/scss/components/_tokens.scss'), 'utf8');
    const primitives = readFileSync(resolve(process.cwd(), 'src/scss/components/_primitives.scss'), 'utf8');
    const styleScss = readFileSync(resolve(process.cwd(), 'src/scss/style.scss'), 'utf8');
    const shellHostJs = readFileSync(resolve(process.cwd(), 'src/ugram/shellHost.js'), 'utf8');

    expect(tokens).toContain('--ds-surface-elevated-hover: color-mix(in srgb, var(--surface-color) var(--ds-pct-86), var(--primary-text-color));');
    expect(tokens).toContain('--ds-surface-elevated-active: color-mix(in srgb, var(--surface-color) var(--ds-pct-78), var(--primary-text-color));');
    expect(tokens).toContain('--ds-surface-chip: color-mix(in srgb, var(--surface-color) var(--ds-pct-92), var(--primary-text-color));');
    expect(tokens).toContain('--ds-surface-chip-hover: color-mix(in srgb, var(--surface-color) var(--ds-pct-82), var(--primary-text-color));');
    expect(tokens).toContain('--ds-pill-bg:');
    expect(tokens).toContain('--ds-pill-hover-bg:');
    expect(tokens).toContain('--ds-pill-active-bg:');
    expect(tokens).toContain('--ds-pill-active-fg:');

    // Opaque hover guarantee: .ds-pill--surface never uses translucent rgba or --ds-surface-hover
    const surfaceStart = primitives.indexOf('.ds-pill--surface {');
    const surfaceBlock = primitives.slice(
      surfaceStart,
      primitives.indexOf('.ds-pill--subtle {', surfaceStart)
    );
    expect(surfaceBlock).toContain('var(--ds-pill-hover-bg)');
    expect(surfaceBlock).not.toMatch(/rgba\(|--ds-surface-hover\b/);

    expect(styleScss).toContain('@use "components/primitives";');
    expect(shellHostJs).toContain("import '@/scss/components/_primitives.scss';");
  });

  it('uses zero raw native checkboxes across Automations Vue SFCs', () => {
    const files = [
      'src/ugram/multimodal/AutomationPanel.vue',
      'src/ugram/multimodal/AutomationRuleEditor.vue',
      'src/ugram/multimodal/TelegramPeerPicker.vue'
    ];
    for(const rel of files) {
      const source = readFileSync(resolve(process.cwd(), rel), 'utf8');
      expect(source, rel).not.toMatch(/type=["']checkbox["']/);
    }
  });
});
