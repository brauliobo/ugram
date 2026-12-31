import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {compileScript, compileTemplate, parse} from '@vue/compiler-sfc';
import {createComponent, defineVaporComponent, nextTick} from 'vue';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {mountVueRegion, VueRegionMode} from '@/vue';
import {getIconContent} from '@components/icon';
import Icon from '@/vue/common/display/Icon.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Grid from '@/vue/common/layout/Grid.vue';
import Section from '@/vue/common/layout/Section.vue';
import Row from '@/vue/common/layout/Row.vue';
import Button from '@/vue/common/buttons/Button.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import SectionHeader from '@/vue/common/layout/SectionHeader.vue';
import CheckCircle from '@/vue/common/display/CheckCircle.vue';
import ActionMenu from '@/vue/common/buttons/ActionMenu.vue';
import TextField from '@/vue/common/inputs/TextField.vue';
import Fab from '@/vue/common/buttons/Fab.vue';
import TogglePill from '@/vue/common/buttons/TogglePill.vue';
import SearchInput from '@/vue/common/inputs/SearchInput.vue';
import Textarea from '@/vue/common/inputs/Textarea.vue';
import Select from '@/vue/common/inputs/Select.vue';
import Checkbox from '@/vue/common/inputs/Checkbox.vue';
import Radio from '@/vue/common/inputs/Radio.vue';
import Switch from '@/vue/common/inputs/Switch.vue';
import Range from '@/vue/common/inputs/Range.vue';
import DateTimeInput from '@/vue/common/inputs/DateTimeInput.vue';
import Avatar from '@/vue/common/display/Avatar.vue';
import AvatarPickerButton from '@/vue/common/display/AvatarPickerButton.vue';

const ROOT_DIR = process.cwd();
const DS_PRIMITIVE_FILES = [
  'src/vue/common/display/Icon.vue',
  'src/vue/common/layout/PopupLayout.vue',
  'src/vue/common/layout/Grid.vue',
  'src/vue/common/layout/Section.vue',
  'src/vue/common/layout/Row.vue',
  'src/vue/common/buttons/Button.vue',
  'src/vue/common/layout/Stack.vue',
  'src/vue/common/layout/StateBlock.vue',
  'src/vue/common/layout/SectionHeader.vue',
  'src/vue/common/display/CheckCircle.vue',
  'src/vue/common/buttons/ActionMenu.vue',
  'src/vue/common/inputs/TextField.vue',
  'src/vue/common/buttons/Fab.vue'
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
  it('compiles all 13 Ds* primitives in Pure Vapor + Pug mode with zero hardcoded hex colors', () => {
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

  it('mounts Icon with glyph, size, state classes, and accessible attributes', async() => {
    const {target: decorativeTarget} = mountPureVapor(Icon, {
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

    const {target: labeledTarget} = mountPureVapor(Icon, {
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

  it('mounts PopupLayout with header, body, footer slots and layout modifiers', async() => {
    const Host = createSlotHost(
      PopupLayout,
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

  it('mounts Grid with column count, minItemWidth, gap, align, and scrollable classes', async() => {
    const {target: fixedTarget} = mountPureVapor(Grid, {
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

    const {target: autoTarget} = mountPureVapor(Grid, {
      minItemWidth: '120px',
      gap: 'lg'
    });
    await nextTick();

    const autoGrid = autoTarget.querySelector('.ds-grid');
    expect(autoGrid.classList.contains('ds-grid--gap-lg')).toBe(true);
    expect(autoGrid.style.gridTemplateColumns).toBe('repeat(auto-fill, minmax(120px, 1fr))');
  });

  it('mounts Section with title, caption, variant, padding, gap, and body slot', async() => {
    const Host = createSlotHost(
      Section,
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

  it('mounts Row in clickable and static modes and enforces disabled click guard', async() => {
    const onClick = vi.fn();
    const {target: clickableTarget} = mountPureVapor(Row, {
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
    const {target: disabledTarget} = mountPureVapor(Row, {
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

    const {target: staticTarget} = mountPureVapor(Row, {
      clickable: false,
      title: 'Static info',
      testId: 'ds-row-static'
    });
    await nextTick();

    const staticRow = staticTarget.querySelector('[data-testid="ds-row-static"]');
    expect(staticRow.tagName).toBe('DIV');
    expect(staticRow.querySelector('.ds-row__title')?.textContent).toBe('Static info');
  });

  it('mounts Button with variants, icon, loading/disabled guards, and click emit', async() => {
    const onClick = vi.fn();
    const Host = createSlotHost(
      Button,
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
    const {target: loadingTarget} = mountPureVapor(Button, {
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

  it('mounts Stack with direction, gap, align, justify, wrap, and fullWidth classes', async() => {
    const Host = createSlotHost(
      Stack,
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

  it('mounts StateBlock across empty, loading, and error kinds with slot and action emit', async() => {
    const onAction = vi.fn();
    const EmptyHost = createSlotHost(
      StateBlock,
      {
        kind: 'empty',
        icon: 'search',
        title: 'Nothing found',
        message: 'Try a different query',
        actionLabel: 'Reset',
        actionTestId: 'state-reset',
        testId: 'state-empty',
        onAction
      },
      {
        default: () => textNode('span', 'Extra hint', 'state-extra')
      }
    );
    const {target: emptyTarget} = mountPureVapor(EmptyHost);
    await nextTick();

    const emptyRoot = emptyTarget.querySelector('[data-testid="state-empty"]');
    expect(emptyRoot).toBeTruthy();
    expect(emptyRoot.classList.contains('ds-state-block--empty')).toBe(true);
    expect(emptyRoot.getAttribute('role')).toBeNull();
    expect(emptyRoot.querySelector('.ds-icon')?.classList.contains('is-muted')).toBe(true);
    expect(emptyRoot.querySelector('.ds-state-block__title')?.textContent).toBe('Nothing found');
    expect(emptyRoot.querySelector('.ds-state-block__message')?.textContent).toBe('Try a different query');
    expect(emptyRoot.querySelector('.state-extra')?.textContent).toBe('Extra hint');

    const actionBtn = emptyRoot.querySelector('[data-testid="state-reset"]');
    expect(actionBtn).toBeTruthy();
    actionBtn.click();
    expect(onAction).toHaveBeenCalledTimes(1);

    const {target: loadingTarget} = mountPureVapor(StateBlock, {
      kind: 'loading',
      compact: true,
      message: 'Loading items…',
      testId: 'state-loading'
    });
    await nextTick();

    const loadingRoot = loadingTarget.querySelector('[data-testid="state-loading"]');
    expect(loadingRoot.classList.contains('ds-state-block--loading')).toBe(true);
    expect(loadingRoot.classList.contains('is-compact')).toBe(true);
    expect(loadingRoot.getAttribute('role')).toBe('status');
    expect(loadingRoot.querySelector('.ds-state-block__message')?.textContent).toBe('Loading items…');

    const {target: errorTarget} = mountPureVapor(StateBlock, {
      kind: 'error',
      icon: 'info',
      title: 'Failed',
      message: 'Network error',
      testId: 'state-error'
    });
    await nextTick();

    const errorRoot = errorTarget.querySelector('[data-testid="state-error"]');
    expect(errorRoot.classList.contains('ds-state-block--error')).toBe(true);
    expect(errorRoot.getAttribute('role')).toBe('alert');
    expect(errorRoot.querySelector('.ds-icon')?.classList.contains('is-danger')).toBe(true);
  });

  it('mounts SectionHeader with variants, modifiers, title fallback, and trailing slot', async() => {
    const {target: plainTarget} = mountPureVapor(SectionHeader, {
      title: 'Notifications',
      variant: 'muted',
      uppercase: true,
      divider: true,
      testId: 'section-header-plain'
    });
    await nextTick();

    const plain = plainTarget.querySelector('[data-testid="section-header-plain"]');
    expect(plain).toBeTruthy();
    expect(plain.classList.contains('ds-section-header--muted')).toBe(true);
    expect(plain.classList.contains('is-uppercase')).toBe(true);
    expect(plain.classList.contains('has-divider')).toBe(true);
    expect(plain.querySelector('.ds-section-header__title')?.textContent.trim()).toBe('Notifications');
    expect(plain.querySelector('.ds-section-header__trailing')).toBeNull();

    const SlottedHost = createSlotHost(
      SectionHeader,
      {
        variant: 'accent',
        testId: 'section-header-slotted'
      },
      {
        default: () => textNode('span', 'Pinned', 'custom-title'),
        trailing: () => textNode('span', '3', 'custom-count')
      }
    );
    const {target: slottedTarget} = mountPureVapor(SlottedHost);
    await nextTick();

    const slotted = slottedTarget.querySelector('[data-testid="section-header-slotted"]');
    expect(slotted.classList.contains('ds-section-header--accent')).toBe(true);
    expect(slotted.querySelector('.custom-title')?.textContent).toBe('Pinned');
    expect(slotted.querySelector('.ds-section-header__trailing .custom-count')?.textContent).toBe('3');
  });

  it('mounts CheckCircle in unchecked, checked, disabled, and sized states', async() => {
    const {target: uncheckedTarget} = mountPureVapor(CheckCircle, {
      checked: false,
      size: 'sm'
    });
    await nextTick();

    const unchecked = uncheckedTarget.querySelector('.ds-check-circle');
    expect(unchecked).toBeTruthy();
    expect(unchecked.getAttribute('aria-hidden')).toBe('true');
    expect(unchecked.classList.contains('ds-check-circle--sm')).toBe(true);
    expect(unchecked.classList.contains('is-checked')).toBe(false);
    expect(unchecked.querySelector('.ds-icon')).toBeNull();

    const {target: checkedTarget} = mountPureVapor(CheckCircle, {
      checked: true,
      disabled: true,
      size: 'lg'
    });
    await nextTick();

    const checked = checkedTarget.querySelector('.ds-check-circle');
    expect(checked.classList.contains('ds-check-circle--lg')).toBe(true);
    expect(checked.classList.contains('is-checked')).toBe(true);
    expect(checked.classList.contains('is-disabled')).toBe(true);
    expect(checked.querySelector('.ds-icon')?.textContent.trim()).toBe(getIconContent('check'));
  });

  it('mounts ActionMenu with item selection, disabled guard, Escape, and outside pointerdown close', async() => {
    const {target: closedTarget} = mountPureVapor(ActionMenu, {
      open: false,
      items: [{key: 'edit', label: 'Edit'}],
      testId: 'action-menu-closed'
    });
    await nextTick();
    expect(closedTarget.querySelector('[data-testid="action-menu-closed"]')).toBeNull();

    const onSelect = vi.fn();
    const onClose = vi.fn();
    const items = [
      {key: 'edit', label: 'Edit', icon: 'edit', active: true, testId: 'menu-item-edit'},
      {key: 'locked', label: 'Locked', disabled: true, testId: 'menu-item-locked'},
      {key: 'delete', label: 'Delete', icon: 'delete', danger: true, testId: 'menu-item-delete'}
    ];
    const {target: openTarget} = mountPureVapor(ActionMenu, {
      open: true,
      items,
      align: 'start',
      position: 'top',
      testId: 'action-menu-open',
      onSelect,
      onClose
    });
    await nextTick();

    const menu = openTarget.querySelector('[data-testid="action-menu-open"]');
    expect(menu).toBeTruthy();
    expect(menu.getAttribute('role')).toBe('menu');
    expect(menu.classList.contains('ds-action-menu--start')).toBe(true);
    expect(menu.classList.contains('ds-action-menu--top')).toBe(true);

    const editBtn = menu.querySelector('[data-testid="menu-item-edit"]');
    const lockedBtn = menu.querySelector('[data-testid="menu-item-locked"]');
    const deleteBtn = menu.querySelector('[data-testid="menu-item-delete"]');
    expect(editBtn.getAttribute('role')).toBe('menuitem');
    expect(editBtn.classList.contains('is-active')).toBe(true);
    expect(editBtn.querySelector('.ds-icon')).toBeTruthy();
    expect(lockedBtn.disabled).toBe(true);
    expect(deleteBtn.classList.contains('is-danger')).toBe(true);
    expect(deleteBtn.querySelector('.ds-icon')?.classList.contains('is-danger')).toBe(true);

    lockedBtn.click();
    expect(onSelect).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();

    editBtn.click();
    expect(onSelect).toHaveBeenCalledWith(items[0]);
    expect(onClose).toHaveBeenCalledTimes(1);

    // Inside pointerdown should not trigger close
    menu.dispatchEvent(new Event('pointerdown', {bubbles: true}));
    expect(onClose).toHaveBeenCalledTimes(1);

    // Outside pointerdown should trigger close
    document.body.dispatchEvent(new Event('pointerdown', {bubbles: true}));
    expect(onClose).toHaveBeenCalledTimes(2);

    // Escape key should trigger close
    document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('mounts TextField with slots, input/change/focus/blur/keydown events, error and hint states', async() => {
    const onUpdate = vi.fn();
    const onInput = vi.fn();
    const onChange = vi.fn();
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    const onKeydown = vi.fn();

    const Host = createSlotHost(
      TextField,
      {
        modelValue: 'alice',
        label: 'Username',
        placeholder: 'Enter username',
        type: 'text',
        inputId: 'ds-field-username',
        name: 'username',
        inputTestId: 'ds-text-field-input',
        autocomplete: 'username',
        maxlength: 32,
        required: true,
        autofocus: true,
        hint: 'Public handle',
        variant: 'underline',
        'onUpdate:modelValue': onUpdate,
        onInput,
        onChange,
        onFocus,
        onBlur,
        onKeydown
      },
      {
        leading: () => textNode('span', '@', 'field-prefix'),
        trailing: () => textNode('span', 'bot', 'field-suffix')
      }
    );
    const {target} = mountPureVapor(Host);
    await nextTick();

    const root = target.querySelector('.ds-text-field');
    const label = target.querySelector('label.ds-text-field__label');
    const input = target.querySelector('[data-testid="ds-text-field-input"]');
    expect(root.classList.contains('ds-text-field--underline')).toBe(true);
    expect(label?.textContent).toBe('Username');
    expect(label?.getAttribute('for')).toBe('ds-field-username');
    expect(input).toBeTruthy();
    expect(input.id).toBe('ds-field-username');
    expect(input.name).toBe('username');
    expect(input.value).toBe('alice');
    expect(input.placeholder).toBe('Enter username');
    expect(input.autocomplete).toBe('username');
    expect(input.maxLength).toBe(32);
    expect(input.required).toBe(true);
    expect(input.getAttribute('aria-label')).toBe('Username');
    expect(document.activeElement).toBe(input);
    expect(root.classList.contains('is-focused')).toBe(true);
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(target.querySelector('.field-prefix')?.textContent).toBe('@');
    expect(target.querySelector('.field-suffix')?.textContent).toBe('bot');
    expect(target.querySelector('.ds-text-field__message')?.textContent).toBe('Public handle');

    input.value = 'bob';
    input.dispatchEvent(new Event('input', {bubbles: true}));
    input.dispatchEvent(new Event('change', {bubbles: true}));
    input.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}));
    await nextTick();

    expect(onUpdate).toHaveBeenCalledWith('bob');
    expect(onInput).toHaveBeenCalledWith('bob', expect.any(Event));
    expect(onChange).toHaveBeenCalledWith('bob', expect.any(Event));
    expect(onKeydown).toHaveBeenCalledTimes(1);

    input.dispatchEvent(new Event('blur'));
    await nextTick();
    expect(root.classList.contains('is-focused')).toBe(false);
    expect(onBlur).toHaveBeenCalledTimes(1);

    input.dispatchEvent(new Event('focus'));
    await nextTick();
    expect(root.classList.contains('is-focused')).toBe(true);
    expect(onFocus).toHaveBeenCalledTimes(2);

    const {target: errorTarget} = mountPureVapor(TextField, {
      modelValue: 'bad',
      label: 'Email',
      error: 'Invalid email',
      hint: 'Hidden by error',
      disabled: true,
      inputTestId: 'ds-text-field-error'
    });
    await nextTick();

    const errorRoot = errorTarget.querySelector('.ds-text-field');
    const errorInput = errorTarget.querySelector('[data-testid="ds-text-field-error"]');
    expect(errorRoot.classList.contains('is-invalid')).toBe(true);
    expect(errorRoot.classList.contains('is-disabled')).toBe(true);
    expect(errorInput.disabled).toBe(true);
    expect(errorInput.getAttribute('aria-invalid')).toBe('true');
    const errorMsg = errorRoot.querySelector('.ds-text-field__message.is-error');
    expect(errorMsg?.textContent).toBe('Invalid email');
  });

  it('mounts Fab with icon, fixed/visible modifiers, click emit, and disabled/busy guards', async() => {
    const onClick = vi.fn();
    const {target} = mountPureVapor(Fab, {
      icon: 'add',
      ariaLabel: 'New message',
      fixed: true,
      visible: true,
      testId: 'ds-fab-new',
      onClick
    });
    await nextTick();

    const fab = target.querySelector('button[data-testid="ds-fab-new"]');
    expect(fab).toBeTruthy();
    expect(fab.type).toBe('button');
    expect(fab.classList.contains('ds-fab')).toBe(true);
    expect(fab.classList.contains('is-fixed')).toBe(true);
    expect(fab.classList.contains('is-visible')).toBe(true);
    expect(fab.getAttribute('aria-label')).toBe('New message');
    expect(fab.querySelector('.ds-icon')?.textContent.trim()).toBe(getIconContent('add'));

    fab.click();
    expect(onClick).toHaveBeenCalledTimes(1);

    const onBlockedClick = vi.fn();
    const {target: busyTarget} = mountPureVapor(Fab, {
      icon: 'check',
      ariaLabel: 'Saving',
      busy: true,
      visible: false,
      testId: 'ds-fab-busy',
      onClick: onBlockedClick
    });
    await nextTick();

    const busyFab = busyTarget.querySelector('button[data-testid="ds-fab-busy"]');
    expect(busyFab.disabled).toBe(true);
    expect(busyFab.getAttribute('aria-busy')).toBe('true');
    expect(busyFab.classList.contains('is-visible')).toBe(false);
    busyFab.click();
    expect(onBlockedClick).not.toHaveBeenCalled();
  });

  it('exposes el, $el, and existing control methods via defineExpose on interactive and ref primitives', async() => {
    const createFakeAvatarController = () => ({
      getSnapshot: () => ({
        color: 'blue',
        error: false,
        forum: false,
        hasPhoto: false,
        icon: '',
        imageError: false,
        imageUrl: '',
        initials: 'AB',
        label: 'Alice',
        loading: false,
        monoforum: false,
        subscribed: false,
        videoStartTs: 0,
        videoUrl: ''
      }),
      subscribe: () => () => {},
      refresh: () => Promise.resolve(),
      update: () => Promise.resolve(),
      dispose: () => {}
    });
    const fakeMiddleware = () => () => true;

    const cases = [
      {name: 'Button', component: Button, props: {testId: 'ref-btn'}, selector: '[data-testid="ref-btn"]', methods: ['focus', 'scrollIntoView']},
      {name: 'TogglePill (button)', component: TogglePill, props: {label: 'Filter', testId: 'ref-pill'}, selector: '[data-testid="ref-pill"]', methods: ['focus', 'scrollIntoView']},
      {name: 'TogglePill (removable)', component: TogglePill, props: {label: 'Tag', removable: true, testId: 'ref-pill-rm'}, selector: '[data-testid="ref-pill-rm"]', methods: ['focus', 'scrollIntoView']},
      {name: 'Fab', component: Fab, props: {icon: 'add', ariaLabel: 'Add', testId: 'ref-fab'}, selector: '[data-testid="ref-fab"]', methods: ['focus', 'scrollIntoView']},
      {name: 'ActionMenu', component: ActionMenu, props: {open: true, items: [{key: 'a', label: 'A'}], testId: 'ref-menu'}, selector: '[data-testid="ref-menu"]', refs: ['menuEl']},
      {name: 'TextField', component: TextField, props: {modelValue: 'x', inputTestId: 'ref-tf'}, selector: '.ds-text-field', methods: ['focus', 'blur', 'select'], refs: ['inputEl']},
      {name: 'SearchInput', component: SearchInput, props: {modelValue: 'q', inputTestId: 'ref-si'}, selector: '.standard-search-input', methods: ['focus', 'blur', 'select'], refs: ['inputEl']},
      {name: 'Textarea', component: Textarea, props: {modelValue: 't', inputTestId: 'ref-ta'}, selector: '.standard-textarea', methods: ['focus', 'blur', 'select', 'resize'], refs: ['textareaEl']},
      {name: 'Select', component: Select, props: {modelValue: 'a', options: [{value: 'a', label: 'A'}], selectTestId: 'ref-sel'}, selector: '.standard-select', methods: ['focus', 'open', 'close'], refs: ['triggerEl']},
      {name: 'Checkbox', component: Checkbox, props: {modelValue: true, label: 'Ok', inputTestId: 'ref-cb'}, selector: '.standard-checkbox', methods: ['focus'], refs: ['inputEl']},
      {name: 'Radio', component: Radio, props: {modelValue: 'a', value: 'a', label: 'A', inputTestId: 'ref-rad'}, selector: '.standard-radio', methods: ['focus'], refs: ['inputEl']},
      {name: 'Switch', component: Switch, props: {checked: true, label: 'On', testId: 'ref-sw'}, selector: '[data-testid="ref-sw"]', methods: ['focus', 'scrollIntoView']},
      {name: 'Range', component: Range, props: {modelValue: 50, inputTestId: 'ref-rng'}, selector: '.standard-range', methods: ['focus'], refs: ['inputEl']},
      {name: 'DateTimeInput', component: DateTimeInput, props: {modelValue: '2026-01-01', inputTestId: 'ref-dt'}, selector: '.standard-datetime-wrap', methods: ['focus'], refs: ['inputEl']},
      {name: 'Avatar', component: Avatar, props: {peerId: 1, middleware: fakeMiddleware, controllerFactory: createFakeAvatarController}, selector: '.ui-avatar', methods: ['scrollIntoView']},
      {name: 'AvatarPickerButton', component: AvatarPickerButton, props: {peerId: 1, label: 'Pick', middleware: fakeMiddleware, controllerFactory: createFakeAvatarController, testId: 'ref-apb'}, selector: '[data-testid="ref-apb"]', methods: ['focus', 'scrollIntoView']},
      {name: 'Row (clickable)', component: Row, props: {clickable: true, title: 'Click', testId: 'ref-row-btn'}, selector: '[data-testid="ref-row-btn"]', methods: ['focus', 'scrollIntoView']},
      {name: 'Row (static)', component: Row, props: {clickable: false, title: 'Static', testId: 'ref-row-div'}, selector: '[data-testid="ref-row-div"]', methods: ['focus', 'scrollIntoView']}
    ];

    for(const item of cases) {
      const {target, handle} = mountPureVapor(item.component, item.props);
      await nextTick();
      const rootEl = target.querySelector(item.selector);
      expect(rootEl, item.name).toBeInstanceOf(HTMLElement);
      expect(handle.instance.$el, `${item.name} $el`).toBe(rootEl);
      expect(handle.instance.el, `${item.name} el`).toBe(rootEl);
      for(const method of item.methods || []) {
        expect(typeof handle.instance[method], `${item.name}.${method}`).toBe('function');
      }
      for(const refName of item.refs || []) {
        expect(handle.instance[refName], `${item.name}.${refName}`).toBeInstanceOf(HTMLElement);
      }
    }
  });
});
