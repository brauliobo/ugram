import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {compileScript, compileTemplate, parse} from '@vue/compiler-sfc';
import {createComponent, defineVaporComponent, nextTick} from 'vue';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {mountVueRegion, VueRegionMode} from '@/vue';
import {getIconContent} from '@components/icon';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsGrid from '@/vue/common/DsGrid.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsRow from '@/vue/common/DsRow.vue';
import DsButton from '@/vue/common/DsButton.vue';
import DsStack from '@/vue/common/DsStack.vue';

const ROOT_DIR = process.cwd();
const DS_PRIMITIVE_FILES = [
  'src/vue/common/DsIcon.vue',
  'src/vue/common/DsPopupLayout.vue',
  'src/vue/common/DsGrid.vue',
  'src/vue/common/DsSection.vue',
  'src/vue/common/DsRow.vue',
  'src/vue/common/DsButton.vue',
  'src/vue/common/DsStack.vue'
];

const cleanups = [];

function mountPureVapor(component, props = {}) {
  const target = document.createElement('div');
  document.body.append(target);
  const handle = mountVueRegion({
    component,
    mode: VueRegionMode.PURE_VAPOR,
    props,
    target
  });
  cleanups.push(() => {
    handle.unmount();
    target.remove();
  });
  return {target, handle};
}

function createSlotHost(ChildComponent, childProps, slotFactories) {
  return defineVaporComponent({
    setup() {
      return createComponent(ChildComponent, childProps, slotFactories);
    }
  });
}

function textNode(tag, text, className) {
  const el = document.createElement(tag);
  if(className) el.className = className;
  el.textContent = text;
  return el;
}

afterEach(() => {
  cleanups.splice(0).forEach((fn) => fn());
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('Ds* common Pure Vapor primitives', () => {
  it('compiles all 7 Ds* primitives in Pure Vapor + Pug mode with zero hardcoded hex colors', () => {
    for(const relPath of DS_PRIMITIVE_FILES) {
      const fullPath = resolve(ROOT_DIR, relPath);
      const source = readFileSync(fullPath, 'utf8');
      expect(source, relPath).toContain('<script setup>');
      expect(source, relPath).toContain('<template lang="pug">');
      expect(source, relPath).not.toMatch(/from ['"]solid-js/);
      expect(source, relPath).not.toMatch(/\b(?:createApp|createVaporApp|vaporInteropPlugin)\b/);
      expect(source, relPath).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);

      const {descriptor, errors} = parse(source, {filename: fullPath});
      expect(errors, relPath).toEqual([]);
      expect(Boolean(descriptor.scriptSetup), relPath).toBe(true);

      const script = compileScript(descriptor, {id: relPath, vapor: true});
      expect(script.content, relPath).toContain('__vapor: true');

      const template = compileTemplate({
        filename: fullPath,
        id: relPath,
        preprocessLang: descriptor.template.lang,
        preprocessOptions: {doctype: 'html'},
        source: descriptor.template.content,
        vapor: true
      });
      expect(template.errors, relPath).toEqual([]);
    }
  });

  it('mounts DsIcon with glyph, size, state classes, and accessible attributes', async() => {
    const {target: decorativeTarget} = mountPureVapor(DsIcon, {
      name: 'check',
      size: 'lg',
      accent: true,
      interactive: true
    });
    await nextTick();

    const icon = decorativeTarget.querySelector('.ds-icon');
    expect(icon).toBeTruthy();
    expect(icon.classList.contains('tgico')).toBe(true);
    expect(icon.classList.contains('ds-icon--lg')).toBe(true);
    expect(icon.classList.contains('is-accent')).toBe(true);
    expect(icon.classList.contains('is-interactive')).toBe(true);
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(icon.getAttribute('role')).toBeNull();
    expect(icon.textContent.trim()).toBe(getIconContent('check'));

    const {target: labeledTarget} = mountPureVapor(DsIcon, {
      name: 'close',
      label: 'Close dialog',
      danger: true,
      muted: true
    });
    await nextTick();

    const labeledIcon = labeledTarget.querySelector('.ds-icon');
    expect(labeledIcon.getAttribute('aria-hidden')).toBeNull();
    expect(labeledIcon.getAttribute('aria-label')).toBe('Close dialog');
    expect(labeledIcon.getAttribute('role')).toBe('img');
    expect(labeledIcon.classList.contains('is-danger')).toBe(true);
    expect(labeledIcon.classList.contains('is-muted')).toBe(true);
  });

  it('mounts DsPopupLayout with header, body, footer slots and layout modifiers', async() => {
    const Host = createSlotHost(
      DsPopupLayout,
      {
        title: 'Confirm Action',
        subtitle: 'Are you sure?',
        scrollable: false,
        centered: true,
        compact: true,
        gap: 'lg'
      },
      {
        default: () => textNode('p', 'Popup body content', 'body-copy'),
        footer: () => textNode('button', 'Done', 'footer-btn')
      }
    );
    const {target} = mountPureVapor(Host);
    await nextTick();

    const root = target.querySelector('.ds-popup-layout');
    expect(root).toBeTruthy();
    expect(root.classList.contains('ds-popup-layout--gap-lg')).toBe(true);
    expect(root.classList.contains('is-centered')).toBe(true);
    expect(root.classList.contains('is-compact')).toBe(true);
    expect(root.querySelector('.ds-popup-layout__title')?.textContent).toBe('Confirm Action');
    expect(root.querySelector('.ds-popup-layout__subtitle')?.textContent).toBe('Are you sure?');
    expect(root.querySelector('.ds-popup-layout__body')?.classList.contains('is-scrollable')).toBe(false);
    expect(root.querySelector('.body-copy')?.textContent).toBe('Popup body content');
    expect(root.querySelector('.ds-popup-layout__footer .footer-btn')?.textContent).toBe('Done');
  });

  it('mounts DsGrid with column count, minItemWidth, gap, align, and scrollable classes', async() => {
    const {target: fixedTarget} = mountPureVapor(DsGrid, {
      columns: 3,
      gap: 'md',
      scrollable: true,
      align: 'center'
    });
    await nextTick();

    const fixedGrid = fixedTarget.querySelector('.ds-grid');
    expect(fixedGrid).toBeTruthy();
    expect(fixedGrid.classList.contains('ds-grid--gap-md')).toBe(true);
    expect(fixedGrid.classList.contains('is-scrollable')).toBe(true);
    expect(fixedGrid.style.gridTemplateColumns).toBe('repeat(3, minmax(0, 1fr))');
    expect(fixedGrid.style.alignItems).toBe('center');

    const {target: autoTarget} = mountPureVapor(DsGrid, {
      minItemWidth: '120px',
      gap: 'lg'
    });
    await nextTick();

    const autoGrid = autoTarget.querySelector('.ds-grid');
    expect(autoGrid.classList.contains('ds-grid--gap-lg')).toBe(true);
    expect(autoGrid.style.gridTemplateColumns).toBe('repeat(auto-fill, minmax(120px, 1fr))');
  });

  it('mounts DsSection with title, caption, variant, padding, gap, and body slot', async() => {
    const Host = createSlotHost(
      DsSection,
      {
        title: 'Privacy',
        caption: 'Controls who can reach you',
        variant: 'subtle',
        padded: false,
        gap: 'md'
      },
      {
        default: () => textNode('div', 'Section body', 'section-item')
      }
    );
    const {target} = mountPureVapor(Host);
    await nextTick();

    const section = target.querySelector('section.ds-section');
    expect(section).toBeTruthy();
    expect(section.classList.contains('ds-section--subtle')).toBe(true);
    expect(section.classList.contains('ds-section--gap-md')).toBe(true);
    expect(section.classList.contains('is-padded')).toBe(false);
    expect(section.querySelector('.ds-section__title')?.textContent).toBe('Privacy');
    expect(section.querySelector('.ds-section__body .section-item')?.textContent).toBe('Section body');
    expect(section.querySelector('.ds-section__caption')?.textContent).toBe('Controls who can reach you');
  });

  it('mounts DsRow in clickable and static modes and enforces disabled click guard', async() => {
    const onClick = vi.fn();
    const {target: clickableTarget} = mountPureVapor(DsRow, {
      clickable: true,
      icon: 'settings',
      title: 'Notifications',
      subtitle: 'All chats',
      value: 'On',
      selected: true,
      compact: true,
      bordered: true,
      testId: 'ds-row-clickable',
      onClick
    });
    await nextTick();

    const btn = clickableTarget.querySelector('button[data-testid="ds-row-clickable"]');
    expect(btn).toBeTruthy();
    expect(btn.classList.contains('is-clickable')).toBe(true);
    expect(btn.classList.contains('is-selected')).toBe(true);
    expect(btn.classList.contains('is-compact')).toBe(true);
    expect(btn.classList.contains('is-bordered')).toBe(true);
    expect(btn.querySelector('.ds-icon')).toBeTruthy();
    expect(btn.querySelector('.ds-row__title')?.textContent).toBe('Notifications');
    expect(btn.querySelector('.ds-row__subtitle')?.textContent).toBe('All chats');
    expect(btn.querySelector('.ds-row__value')?.textContent).toBe('On');

    btn.click();
    expect(onClick).toHaveBeenCalledTimes(1);

    const onDisabledClick = vi.fn();
    const {target: disabledTarget} = mountPureVapor(DsRow, {
      clickable: true,
      disabled: true,
      danger: true,
      title: 'Delete',
      testId: 'ds-row-disabled',
      onClick: onDisabledClick
    });
    await nextTick();

    const disabledBtn = disabledTarget.querySelector('button[data-testid="ds-row-disabled"]');
    expect(disabledBtn.disabled).toBe(true);
    expect(disabledBtn.classList.contains('is-danger')).toBe(true);
    disabledBtn.click();
    expect(onDisabledClick).not.toHaveBeenCalled();

    const {target: staticTarget} = mountPureVapor(DsRow, {
      clickable: false,
      title: 'Static info',
      testId: 'ds-row-static'
    });
    await nextTick();

    const staticRow = staticTarget.querySelector('[data-testid="ds-row-static"]');
    expect(staticRow.tagName).toBe('DIV');
    expect(staticRow.querySelector('.ds-row__title')?.textContent).toBe('Static info');
  });

  it('mounts DsButton with variants, icon, loading/disabled guards, and click emit', async() => {
    const onClick = vi.fn();
    const Host = createSlotHost(
      DsButton,
      {
        variant: 'secondary',
        size: 'lg',
        icon: 'search',
        fullWidth: true,
        testId: 'ds-btn-primary',
        ariaLabel: 'Search messages',
        onClick
      },
      {
        default: () => document.createTextNode('Search')
      }
    );
    const {target} = mountPureVapor(Host);
    await nextTick();

    const button = target.querySelector('button[data-testid="ds-btn-primary"]');
    expect(button).toBeTruthy();
    expect(button.type).toBe('button');
    expect(button.classList.contains('ds-button--secondary')).toBe(true);
    expect(button.classList.contains('ds-button--lg')).toBe(true);
    expect(button.classList.contains('is-full-width')).toBe(true);
    expect(button.getAttribute('aria-label')).toBe('Search messages');
    expect(button.querySelector('.ds-icon')).toBeTruthy();
    expect(button.textContent).toContain('Search');

    button.click();
    expect(onClick).toHaveBeenCalledTimes(1);

    const onBlockedClick = vi.fn();
    const {target: loadingTarget} = mountPureVapor(DsButton, {
      variant: 'danger-solid',
      loading: true,
      testId: 'ds-btn-loading',
      onClick: onBlockedClick
    });
    await nextTick();

    const loadingBtn = loadingTarget.querySelector('button[data-testid="ds-btn-loading"]');
    expect(loadingBtn.disabled).toBe(true);
    expect(loadingBtn.getAttribute('aria-busy')).toBe('true');
    expect(loadingBtn.classList.contains('is-loading')).toBe(true);
    loadingBtn.click();
    expect(onBlockedClick).not.toHaveBeenCalled();
  });

  it('mounts DsStack with direction, gap, align, justify, wrap, and fullWidth classes', async() => {
    const Host = createSlotHost(
      DsStack,
      {
        direction: 'row',
        gap: 'xl',
        align: 'center',
        justify: 'between',
        wrap: true,
        fullWidth: true
      },
      {
        default: () => textNode('span', 'Stacked item', 'stack-child')
      }
    );
    const {target} = mountPureVapor(Host);
    await nextTick();

    const stack = target.querySelector('.ds-stack');
    expect(stack).toBeTruthy();
    expect(stack.classList.contains('ds-stack--row')).toBe(true);
    expect(stack.classList.contains('ds-stack--gap-xl')).toBe(true);
    expect(stack.classList.contains('ds-stack--align-center')).toBe(true);
    expect(stack.classList.contains('ds-stack--justify-between')).toBe(true);
    expect(stack.classList.contains('is-wrap')).toBe(true);
    expect(stack.classList.contains('is-full-width')).toBe(true);
    expect(stack.querySelector('.stack-child')?.textContent).toBe('Stacked item');
  });
});
