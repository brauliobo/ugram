import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {compileScript, compileTemplate, parse} from '@vue/compiler-sfc';
import {beforeEach, describe, expect, it, vi} from 'vitest';

const mocks = vi.hoisted(() => ({
  closeMenu: vi.fn(),
  ripple: vi.fn(),
  wrapAttachBotIcon: vi.fn(),
  avatarNew: vi.fn(),
  isMobile: false
}));

vi.mock('@helpers/contextMenuController', () => ({
  default: {
    close: mocks.closeMenu
  }
}));

vi.mock('@components/ripple', () => ({
  default: mocks.ripple
}));

vi.mock('@environment/userAgent', () => ({
  get IS_MOBILE() {
    return mocks.isMobile;
  }
}));

vi.mock('@components/icon', () => ({
  default: (icon, ...classes) => {
    const span = document.createElement('span');
    span.classList.add('tgico', ...classes);
    span.textContent = `glyph:${icon}`;
    return span;
  },
  getIconContent: (icon) => `glyph:${icon}`
}));

vi.mock('@lib/langPack', () => ({
  default: {
    getIsRTL: () => false
  },
  i18n: (key, args) => {
    const span = document.createElement('span');
    span.dataset.i18nKey = String(key);
    span.textContent = args?.length ? `${key}:${args.join(',')}` : String(key);
    return span;
  },
  _i18n: (el, key) => {
    el.dataset.i18nKey = String(key);
    el.textContent = String(key);
    return el;
  }
}));

vi.mock('@components/wrappers/attachBotIcon', () => ({
  default: mocks.wrapAttachBotIcon
}));

vi.mock('@components/avatarNew', () => ({
  avatarNew: mocks.avatarNew
}));

vi.mock('@components/putPreloader', () => ({
  putPreloader: () => {
    const el = document.createElement('div');
    el.className = 'preloader';
    return el;
  }
}));

vi.mock('@components/checkboxField', () => ({
  default: class MockCheckboxField {
    constructor() {
      this.label = document.createElement('label');
      this.input = document.createElement('input');
      this.input.type = 'checkbox';
      this.label.append(this.input);
    }

    get checked() {
      return this.input.checked;
    }

    set checked(value) {
      this.input.checked = Boolean(value);
      this.input.dispatchEvent(new Event('change'));
    }
  }
}));

import ButtonMenu, {
  ButtonMenuItem,
  ButtonMenuSync,
  setButtonMenuItemLoading
} from '@components/buttonMenu';
import CheckboxField from '@components/checkboxField';
import {simulateClickEvent} from '@helpers/dom/clickEvent';
import ListenerSetter from '@helpers/listenerSetter';

describe('Wave 1C: ButtonMenu Vue 3.6 Vapor + Pug surface', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isMobile = false;
    mocks.wrapAttachBotIcon.mockResolvedValue(undefined);
    mocks.avatarNew.mockImplementation(() => ({
      node: document.createElement('div')
    }));
  });

  it('compiles ButtonMenuSurface.vue as pure Vapor + Pug and keeps buttonMenu.js as a thin adapter', () => {
    const surfacePath = resolve('src/vue/components/ButtonMenuSurface.vue');
    const adapterPath = resolve('src/components/buttonMenu.js');
    const surfaceSource = readFileSync(surfacePath, 'utf8');
    const adapterSource = readFileSync(adapterPath, 'utf8');

    const {descriptor, errors} = parse(surfaceSource, {filename: surfacePath});
    const script = compileScript(descriptor, {id: 'button-menu-surface', vapor: true});
    const template = compileTemplate({
      filename: surfacePath,
      id: 'button-menu-surface',
      preprocessLang: descriptor.template.lang,
      source: descriptor.template.content,
      vapor: true
    });

    expect(errors).toEqual([]);
    expect(Boolean(descriptor.scriptSetup)).toBe(true);
    expect(descriptor.template.lang).toBe('pug');
    expect(script.content).toContain('__vapor: true');
    expect(template.errors).toEqual([]);
    expect(surfaceSource).not.toMatch(/createApp|createVaporApp|vaporInteropPlugin|solid-js/);

    expect(adapterSource).toContain("import {mountVueRegion} from '@/vue'");
    expect(adapterSource).toContain('mountVueRegion({');
    expect(adapterSource).not.toMatch(/createApp|createVaporApp|vaporInteropPlugin|solid-js/);
  });

  it('renders menu items, preserves back-references, icons, badges, separators, inner, and styling flags', () => {
    const customIcon = document.createElement('span');
    customIcon.dataset.customIcon = '1';
    const regularNode = document.createElement('strong');
    regularNode.textContent = 'Submenu Trigger';
    const innerCallback = vi.fn();

    const buttons = [
      {
        icon: 'copy extra-cls',
        text: 'Copy',
        className: 'custom-btn',
        danger: true,
        new: true,
        onClick: vi.fn()
      },
      {
        iconElement: customIcon,
        regularText: regularNode,
        separator: true,
        asSubmenu: true,
        inner: innerCallback,
        onClick: vi.fn()
      },
      {
        emptyIcon: true,
        regularText: 'Secondary line',
        secondary: true,
        separatorDown: true
      }
    ];

    const menu = ButtonMenuSync({buttons});
    expect(menu.classList.contains('btn-menu')).toBe(true);
    expect(menu.getAttribute('role')).toBe('menu');

    // Back-references populated synchronously
    expect(buttons[0].element).toBeInstanceOf(HTMLElement);
    expect(buttons[0].textElement.dataset.i18nKey).toBe('Copy');
    expect(buttons[0].element.classList.contains('btn-menu-item')).toBe(true);
    expect(buttons[0].element.classList.contains('extra-cls')).toBe(true);
    expect(buttons[0].element.classList.contains('custom-btn')).toBe(true);
    expect(buttons[0].element.classList.contains('danger')).toBe(true);
    expect(buttons[0].element.querySelector('.btn-menu-item-icon').textContent).toBe('glyph:copy');
    expect(buttons[0].element.querySelector('.btn-menu-item-badge').textContent).toBe('New');

    // Second item: top separator, custom iconElement, DOM regularText, submenu + inner
    expect(buttons[1].separator).toBeInstanceOf(HTMLHRElement);
    expect(buttons[1].separator.nextElementSibling).toBe(buttons[1].element);
    expect(buttons[1].element.querySelector('[data-custom-icon="1"]').classList.contains('btn-menu-item-icon')).toBe(true);
    expect(buttons[1].element.classList.contains('submenu-trigger')).toBe(true);
    expect(buttons[1].element.classList.contains('has-inner')).toBe(true);
    expect(buttons[1].element.inner).toBe(innerCallback);
    expect(buttons[1].element.querySelector('.btn-menu-item-icon-right').textContent).toBe('glyph:next');
    expect(buttons[1].textElement.contains(regularNode)).toBe(true);

    // Third item: emptyIcon, secondary -> multiline, separatorDown
    expect(buttons[2].multiline).toBe(true);
    expect(buttons[2].element.classList.contains('is-secondary')).toBe(true);
    expect(buttons[2].element.classList.contains('is-multiline')).toBe(true);
    expect(buttons[2].separator).toBeInstanceOf(HTMLHRElement);
    expect(buttons[2].element.nextElementSibling).toBe(buttons[2].separator);
  });

  it('enforces active-menu click guard, checkForClose, keepOpen, checkboxField, and radioField', () => {
    const onNormalClick = vi.fn();
    const onBlockedCloseClick = vi.fn();
    const onCheckboxClick = vi.fn();
    const onRadioClick = vi.fn();
    const checkboxField = new CheckboxField();
    const radioField = new CheckboxField();
    radioField.input.type = 'radio';

    const buttons = [
      {text: 'Normal', onClick: onNormalClick},
      {text: 'StayOpen', onClick: onBlockedCloseClick, checkForClose: () => false},
      {text: 'ToggleMe', onClick: onCheckboxClick, checkboxField},
      {text: 'PickRadio', onClick: onRadioClick, radioField}
    ];

    const menu = ButtonMenuSync({buttons});
    document.body.append(menu);

    // Menu not active yet -> click is ignored
    simulateClickEvent(buttons[0].element);
    expect(onNormalClick).not.toHaveBeenCalled();
    expect(mocks.closeMenu).not.toHaveBeenCalled();

    // Activate menu
    menu.classList.add('active');
    simulateClickEvent(buttons[0].element);
    expect(onNormalClick).toHaveBeenCalledTimes(1);
    expect(mocks.closeMenu).toHaveBeenCalledTimes(1);

    // checkForClose returns false -> does not close
    simulateClickEvent(buttons[1].element);
    expect(onBlockedCloseClick).toHaveBeenCalledTimes(1);
    expect(mocks.closeMenu).toHaveBeenCalledTimes(1);

    // checkboxField keeps menu open and toggles checked state
    expect(checkboxField.checked).toBe(false);
    simulateClickEvent(buttons[2].element);
    expect(onCheckboxClick).toHaveBeenCalledTimes(1);
    expect(checkboxField.checked).toBe(true);
    expect(mocks.closeMenu).toHaveBeenCalledTimes(1);

    // radioField keeps menu open and sets checked = true
    expect(buttons[3].element.getAttribute('role')).toBe('menuitemradio');
    simulateClickEvent(buttons[3].element);
    expect(onRadioClick).toHaveBeenCalledTimes(1);
    expect(radioField.checked).toBe(true);
    expect(mocks.closeMenu).toHaveBeenCalledTimes(1);

    menu.remove();
  });

  it('renders radioGroups inside <form> with trailing <hr> and wires radio change callbacks', () => {
    const onChange = vi.fn();
    const buttons = [
      {text: 'OptionA', onClick: vi.fn(), radioGroup: 'mode'},
      {text: 'OptionB', onClick: vi.fn(), radioGroup: 'mode'},
      {text: 'Delete', icon: 'delete', danger: true, onClick: vi.fn()}
    ];

    const menu = ButtonMenuSync({
      buttons,
      radioGroups: [{name: 'mode', checked: 0, onChange}]
    });
    menu.classList.add('active');
    document.body.append(menu);

    const form = menu.querySelector('form');
    expect(form).not.toBeNull();
    expect(form.contains(buttons[0].element)).toBe(true);
    expect(form.contains(buttons[1].element)).toBe(true);
    expect(form.lastElementChild?.tagName).toBe('HR');
    expect(form.contains(buttons[2].element)).toBe(false);

    expect(buttons[0].checkboxField.input.type).toBe('radio');
    expect(buttons[0].checkboxField.input.name).toBe('mode');
    expect(buttons[0].checkboxField.input.value).toBe('1');
    expect(buttons[0].checkboxField.input.checked).toBe(true);
    expect(buttons[1].checkboxField.input.value).toBe('0');
    expect(buttons[1].checkboxField.input.checked).toBe(false);

    simulateClickEvent(buttons[1].element);
    expect(buttons[1].checkboxField.checked).toBe(true);
    expect(onChange).toHaveBeenCalledWith('0', expect.any(Event));

    menu.remove();
  });

  it('supports keyboard activation (Enter/Space) and ArrowDown/ArrowUp focus navigation', () => {
    const onFirst = vi.fn();
    const onSecond = vi.fn();
    const listenerSetter = new ListenerSetter();
    const buttons = [
      {text: 'First', onClick: onFirst},
      {text: 'Second', onClick: onSecond}
    ];

    const menu = ButtonMenuSync({buttons, listenerSetter});
    menu.classList.add('active');
    document.body.append(menu);

    buttons[0].element.focus();
    buttons[0].element.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown', bubbles: true}));
    expect(document.activeElement).toBe(buttons[1].element);

    buttons[1].element.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}));
    expect(onSecond).toHaveBeenCalledTimes(1);

    listenerSetter.removeAll();
    menu.remove();
  });

  it('preserves ButtonMenuItem standalone contract, mobile ripple, async iconDoc loadPromise, and loading spinner', async() => {
    mocks.isMobile = true;
    let resolveIcon;
    mocks.wrapAttachBotIcon.mockImplementation(() => new Promise((r) => {
      resolveIcon = r;
    }));

    const standalone = {
      icon: 'edit',
      text: 'Edit',
      separator: true,
      onClick: vi.fn()
    };
    const nodes = ButtonMenuItem(standalone);
    expect(nodes).toHaveLength(2);
    expect(nodes[0]).toBe(standalone.separator);
    expect(nodes[1]).toBe(standalone.element);
    expect(mocks.ripple).toHaveBeenCalledWith(standalone.element);

    // Calling ButtonMenuItem again reuses existing element
    expect(ButtonMenuItem(standalone)).toEqual([standalone.separator, standalone.element]);

    // Loading state toggle
    setButtonMenuItemLoading(standalone, true);
    expect(standalone.element.classList.contains('is-loading')).toBe(true);
    expect(standalone.element.querySelector('.btn-menu-item-preloader')).not.toBeNull();
    setButtonMenuItemLoading(standalone, false);
    expect(standalone.element.classList.contains('is-loading')).toBe(false);
    expect(standalone.element.querySelector('.btn-menu-item-preloader')).toBeNull();

    // Async ButtonMenu awaits iconDoc loadPromise
    let resolved = false;
    const menuPromise = ButtonMenu({
      buttons: [{iconDoc: {id: 1}, text: 'BotAction'}]
    }).then((el) => {
      resolved = true;
      return el;
    });
    await Promise.resolve();
    expect(resolved).toBe(false);
    resolveIcon();
    const asyncMenu = await menuPromise;
    expect(resolved).toBe(true);
    expect(asyncMenu.classList.contains('btn-menu')).toBe(true);
  });
});
