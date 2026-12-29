import {readdirSync, readFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {compileScript, compileTemplate, parse} from '@vue/compiler-sfc';
import {createVaporApp, nextTick, ref} from 'vue';
import {afterEach, describe, expect, it, vi} from 'vitest';
import StandardCheckbox from '@/vue/common/StandardCheckbox.vue';
import StandardDateTimeInput from '@/vue/common/StandardDateTimeInput.vue';
import StandardRadio from '@/vue/common/StandardRadio.vue';
import StandardRange from '@/vue/common/StandardRange.vue';
import StandardSearchInput from '@/vue/common/StandardSearchInput.vue';
import StandardSelect from '@/vue/common/StandardSelect.vue';
import StandardTextarea from '@/vue/common/StandardTextarea.vue';

const ROOT = resolve(process.cwd());
const EXCLUDED_FILES = new Set([
  'src/components/vueTabs/UgramSettingsTab.vue',
  'src/components/vueTabs/PrivacyAndSecurityTab.vue',
  'src/components/vueTabs/DataStorageTab.vue',
  'src/components/vueTabs/GeneralSettingsTab.vue',
  'src/components/vueTabs/SettingsOverviewTab.vue'
]);

function listVueFiles(relativeDir) {
  const dir = join(ROOT, relativeDir);
  return readdirSync(dir, {withFileTypes: true})
    .filter((entry) => entry.isFile() && entry.name.endsWith('.vue'))
    .map((entry) => `${relativeDir}/${entry.name}`)
    .filter((relPath) => !EXCLUDED_FILES.has(relPath));
}

function listVueFilesRecursive(relativeDir) {
  const dir = join(ROOT, relativeDir);
  const results = [];
  for(const entry of readdirSync(dir, {withFileTypes: true})) {
    const relPath = `${relativeDir}/${entry.name}`;
    if(entry.isDirectory()) {
      results.push(...listVueFilesRecursive(relPath));
    } else if(entry.isFile() && entry.name.endsWith('.vue')) {
      results.push(relPath);
    }
  }
  return results;
}

let mountedApp;
let mountHost;

afterEach(() => {
  if(mountedApp) {
    mountedApp.unmount();
    mountedApp = undefined;
  }
  if(mountHost) {
    mountHost.remove();
    mountHost = undefined;
  }
});

describe('StandardSearchInput & UI controls audit', () => {
  it('compiles StandardSearchInput.vue in Pure Vapor + Pug with zero hardcoded hex colors', () => {
    const filePath = join(ROOT, 'src/vue/common/StandardSearchInput.vue');
    const source = readFileSync(filePath, 'utf8');
    const {descriptor, errors} = parse(source, {filename: filePath});

    expect(errors).toEqual([]);
    expect(Boolean(descriptor.scriptSetup)).toBe(true);
    expect(descriptor.template?.lang).toBe('pug');

    const scriptResult = compileScript(descriptor, {id: 'standard-search-input'});
    expect(scriptResult.content).toBeTruthy();

    const templateResult = compileTemplate({
      source: descriptor.template.content,
      filename: filePath,
      id: 'standard-search-input',
      preprocessLang: 'pug',
      compilerOptions: {
        mode: 'module',
        vapor: true
      }
    });
    expect(templateResult.errors).toEqual([]);

    const styleContent = descriptor.styles.map((style) => style.content).join('\n');
    expect(styleContent).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(styleContent).toContain('--ds-surface-subtle');
    expect(styleContent).toContain('--ds-border-subtle');
    expect(styleContent).toContain('--ds-border-accent-strong');
    expect(styleContent).toContain('--ds-radius-pill');
    expect(styleContent).toContain('--ds-text-md');
  });

  it('renders search icon, input, and clear button and emits updates cleanly', async() => {
    mountHost = document.createElement('div');
    document.body.append(mountHost);

    const model = ref('');
    const onUpdate = vi.fn((value) => {
      model.value = value;
    });
    const onClear = vi.fn();

    mountedApp = createVaporApp(StandardSearchInput, {
      get modelValue() {
        return model.value;
      },
      placeholder: 'Search languages',
      ariaLabel: 'Search languages',
      inputTestId: 'audit-search-input',
      clearTestId: 'audit-search-clear',
      'onUpdate:modelValue': onUpdate,
      onClear
    });
    mountedApp.mount(mountHost);
    await nextTick();

    const icon = mountHost.querySelector('.standard-search-input-icon');
    const input = mountHost.querySelector('[data-testid="audit-search-input"]');
    expect(icon).toBeTruthy();
    expect(icon.textContent.trim().length).toBeGreaterThan(0);
    expect(input).toBeTruthy();
    expect(input.getAttribute('type')).toBe('search');
    expect(input.getAttribute('placeholder')).toBe('Search languages');
    expect(input.getAttribute('aria-label')).toBe('Search languages');
    expect(mountHost.querySelector('[data-testid="audit-search-clear"]')).toBeNull();

    input.value = 'portuguese';
    input.dispatchEvent(new Event('input', {bubbles: true}));
    await nextTick();

    expect(onUpdate).toHaveBeenCalledWith('portuguese');
    expect(model.value).toBe('portuguese');

    // Re-mount with non-empty modelValue to verify clear button rendering and click behavior
    mountedApp.unmount();
    mountedApp = createVaporApp(StandardSearchInput, {
      modelValue: 'portuguese',
      placeholder: 'Search languages',
      inputTestId: 'audit-search-input',
      clearTestId: 'audit-search-clear',
      'onUpdate:modelValue': onUpdate,
      onClear
    });
    mountedApp.mount(mountHost);
    await nextTick();

    const clearBtn = mountHost.querySelector('[data-testid="audit-search-clear"]');
    expect(clearBtn).toBeTruthy();
    clearBtn.click();
    await nextTick();

    expect(onUpdate).toHaveBeenLastCalledWith('');
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('compiles StandardSelect.vue in Pure Vapor + Pug with zero hardcoded hex colors', () => {
    const filePath = join(ROOT, 'src/vue/common/StandardSelect.vue');
    const source = readFileSync(filePath, 'utf8');
    const {descriptor, errors} = parse(source, {filename: filePath});

    expect(errors).toEqual([]);
    expect(Boolean(descriptor.scriptSetup)).toBe(true);
    expect(descriptor.template?.lang).toBe('pug');

    const scriptResult = compileScript(descriptor, {id: 'standard-select'});
    expect(scriptResult.content).toBeTruthy();

    const templateResult = compileTemplate({
      source: descriptor.template.content,
      filename: filePath,
      id: 'standard-select',
      preprocessLang: 'pug',
      compilerOptions: {
        mode: 'module',
        vapor: true
      }
    });
    expect(templateResult.errors).toEqual([]);

    const styleContent = descriptor.styles.map((style) => style.content).join('\n');
    expect(styleContent).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(styleContent).toContain('--ds-surface-subtle');
    expect(styleContent).toContain('--ds-border-subtle-line');
    expect(styleContent).toContain('--ds-radius-md');
    expect(styleContent).toContain('--ds-text-md');
  });

  it('renders StandardSelect trigger, opens listbox, and emits updates cleanly', async() => {
    mountHost = document.createElement('div');
    document.body.append(mountHost);

    const model = ref('socks5');
    const onUpdate = vi.fn((value) => {
      model.value = value;
    });
    const onChange = vi.fn();

    mountedApp = createVaporApp(StandardSelect, {
      get modelValue() {
        return model.value;
      },
      options: [
        {value: 'socks5', label: 'SOCKS5'},
        {value: 'http', label: 'HTTP'}
      ],
      ariaLabel: 'Connection Type',
      selectTestId: 'audit-select',
      'onUpdate:modelValue': onUpdate,
      onChange
    });
    mountedApp.mount(mountHost);
    await nextTick();

    const trigger = mountHost.querySelector('[data-testid="audit-select"]');
    expect(trigger).toBeTruthy();
    expect(trigger.getAttribute('role')).toBe('combobox');
    expect(trigger.getAttribute('aria-label')).toBe('Connection Type');
    expect(trigger.getAttribute('data-value')).toBe('socks5');
    expect(trigger.textContent).toContain('SOCKS5');
    expect(document.body.querySelector('.standard-select-menu')).toBeNull();

    trigger.click();
    await nextTick();

    const options = document.body.querySelectorAll('.standard-select-menu .standard-select-option');
    expect(options).toHaveLength(2);
    options[1].click();
    await nextTick();

    expect(onUpdate).toHaveBeenCalledWith('http');
    expect(onChange).toHaveBeenCalledWith('http');
    expect(model.value).toBe('http');
    expect(document.body.querySelector('.standard-select-menu')).toBeNull();
  });

  it('compiles StandardTextarea.vue in Pure Vapor + Pug with zero hardcoded hex colors', () => {
    const filePath = join(ROOT, 'src/vue/common/StandardTextarea.vue');
    const source = readFileSync(filePath, 'utf8');
    const {descriptor, errors} = parse(source, {filename: filePath});

    expect(errors).toEqual([]);
    expect(Boolean(descriptor.scriptSetup)).toBe(true);
    expect(descriptor.template?.lang).toBe('pug');

    const scriptResult = compileScript(descriptor, {id: 'standard-textarea'});
    expect(scriptResult.content).toBeTruthy();

    const templateResult = compileTemplate({
      source: descriptor.template.content,
      filename: filePath,
      id: 'standard-textarea',
      preprocessLang: 'pug',
      compilerOptions: {
        mode: 'module',
        vapor: true
      }
    });
    expect(templateResult.errors).toEqual([]);

    const styleContent = descriptor.styles.map((style) => style.content).join('\n');
    expect(styleContent).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(styleContent).toContain('--ds-radius-lg');
    expect(styleContent).toContain('--ds-text-xl');
    expect(styleContent).toContain('--ds-space-2-5');
  });

  it('renders StandardTextarea with label, attributes, and emits updates cleanly', async() => {
    mountHost = document.createElement('div');
    document.body.append(mountHost);

    const model = ref('Initial bio');
    const onUpdate = vi.fn((value) => {
      model.value = value;
    });
    const onInput = vi.fn();

    mountedApp = createVaporApp(StandardTextarea, {
      get modelValue() {
        return model.value;
      },
      inputId: 'audit-textarea-id',
      name: 'bio',
      label: 'Bio',
      maxlength: 70,
      inputTestId: 'audit-textarea',
      showCounter: true,
      'onUpdate:modelValue': onUpdate,
      onInput
    });
    mountedApp.mount(mountHost);
    await nextTick();

    const textarea = mountHost.querySelector('[data-testid="audit-textarea"]');
    const label = mountHost.querySelector('label[for="audit-textarea-id"]');
    expect(textarea).toBeTruthy();
    expect(label?.textContent).toBe('Bio');
    expect(textarea.getAttribute('id')).toBe('audit-textarea-id');
    expect(textarea.getAttribute('name')).toBe('bio');
    expect(textarea.getAttribute('maxlength')).toBe('70');
    expect(textarea.value).toBe('Initial bio');

    textarea.value = 'Updated bio';
    textarea.dispatchEvent(new Event('input', {bubbles: true}));
    await nextTick();

    expect(onUpdate).toHaveBeenCalledWith('Updated bio');
    expect(onInput).toHaveBeenCalledTimes(1);
    expect(model.value).toBe('Updated bio');
  });

  it('fixes radio/checkbox overlap root causes in _row.scss and _checkbox.scss', () => {
    const rowScss = readFileSync(join(ROOT, 'src/scss/partials/_row.scss'), 'utf8');
    const checkboxScss = readFileSync(join(ROOT, 'src/scss/partials/_checkbox.scss'), 'utf8');

    expect(rowScss).toContain('.row-title:has(.radio-field:not(.radio-field-right))');
    expect(rowScss).toContain('position: static;');
    expect(rowScss).toContain('.checkbox-field:not(.checkbox-field-toggle)');
    expect(checkboxScss).toContain('padding-inline-end: calc(var(--size) + var(--spacing-3));');
  });

  it('verifies LanguageSettingsTab uses StandardSearchInput and non-overlapping radio rows', () => {
    const source = readFileSync(join(ROOT, 'src/components/vueTabs/LanguageSettingsTab.vue'), 'utf8');
    expect(source).toContain("import StandardSearchInput from '@/vue/common/StandardSearchInput.vue'");
    expect(source).toContain('StandardSearchInput(');
    expect(source).not.toContain('input.input-search-input');
    expect(source).not.toContain('label.radio-field');
    expect(source).toContain('.radio-field');
    expect(source).toContain('.radio-field-main');
  });

  it('guards all non-excluded vueTabs and popups against raw search inputs and broken row markup', () => {
    const vueFiles = [
      ...listVueFiles('src/components/vueTabs'),
      ...listVueFiles('src/components/popups')
    ];

    const rawSearchViolations = [];
    const hiddenRowIconViolations = [];
    const bareRowRadioViolations = [];

    for(const relPath of vueFiles) {
      const source = readFileSync(join(ROOT, relPath), 'utf8');
      const templateMatch = source.match(/<template[^>]*>([\s\S]*?)<\/template>/);
      if(!templateMatch) {
        continue;
      }
      const lines = templateMatch[1].split('\n');
      for(let i = 0; i < lines.length; i++) {
        const line = lines[i];

        if(line.includes('type="search"')) {
          rawSearchViolations.push(`${relPath}:${i + 1}`);
        }

        if(line.includes('.row-icon') && !line.includes('row-icon-')) {
          const indent = line.search(/\S/);
          for(let j = i - 1; j >= 0; j--) {
            const parentIndent = lines[j].search(/\S/);
            if(parentIndent >= 0 && parentIndent < indent) {
              if(lines[j].includes('.row-with-padding') && !lines[j].includes('.row-with-icon')) {
                hiddenRowIconViolations.push(`${relPath}:${i + 1}`);
              }
              break;
            }
          }
        }

        if(line.includes('type="radio"')) {
          const context = lines.slice(Math.max(0, i - 6), Math.min(lines.length, i + 6)).join('\n');
          if(context.includes('.row-with-padding') && !context.includes('.radio-field')) {
            bareRowRadioViolations.push(`${relPath}:${i + 1}`);
          }
        }
      }
    }

    expect(rawSearchViolations).toEqual([]);
    expect(hiddenRowIconViolations).toEqual([]);
    expect(bareRowRadioViolations).toEqual([]);
  });

  it('guards all vueTabs, popups, and StoryEditorPopup against raw <select> and <textarea> elements', () => {
    const vueFiles = [
      ...listVueFilesRecursive('src/components/vueTabs'),
      ...listVueFilesRecursive('src/components/popups'),
      'src/components/stories/StoryEditorPopup.vue'
    ];

    const rawSelectViolations = [];
    const rawTextareaViolations = [];

    for(const relPath of vueFiles) {
      const source = readFileSync(join(ROOT, relPath), 'utf8');
      const templateMatch = source.match(/<template[^>]*>([\s\S]*?)<\/template>/);
      if(!templateMatch) {
        continue;
      }
      const lines = templateMatch[1].split('\n');
      for(let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if(/^\s*select(?=[(.#\s]|$)|<select\b/.test(line)) {
          rawSelectViolations.push(`${relPath}:${i + 1}`);
        }
        if(/^\s*textarea(?=[(.#\s]|$)|<textarea\b/.test(line)) {
          rawTextareaViolations.push(`${relPath}:${i + 1}`);
        }
      }
    }

    expect(rawSelectViolations).toEqual([]);
    expect(rawTextareaViolations).toEqual([]);
  });

  it('compiles and mounts StandardCheckbox in Pure Vapor + Pug (checkbox and toggle variants)', async() => {
    const filePath = join(ROOT, 'src/vue/common/StandardCheckbox.vue');
    const source = readFileSync(filePath, 'utf8');
    const {descriptor, errors} = parse(source, {filename: filePath});

    expect(errors).toEqual([]);
    expect(Boolean(descriptor.scriptSetup)).toBe(true);
    expect(descriptor.template?.lang).toBe('pug');
    expect(compileScript(descriptor, {id: 'standard-checkbox'}).content).toBeTruthy();

    const templateResult = compileTemplate({
      source: descriptor.template.content,
      filename: filePath,
      id: 'standard-checkbox',
      preprocessLang: 'pug',
      compilerOptions: {mode: 'module', vapor: true}
    });
    expect(templateResult.errors).toEqual([]);

    const styleContent = descriptor.styles.map((style) => style.content).join('\n');
    expect(styleContent).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(styleContent).toContain('--ds-accent-telegram');
    expect(styleContent).toContain('--ds-ring-accent');

    mountHost = document.createElement('div');
    document.body.append(mountHost);

    const model = ref(false);
    const onUpdate = vi.fn((val) => {
      model.value = val;
    });
    const onChange = vi.fn();

    mountedApp = createVaporApp(StandardCheckbox, {
      get modelValue() {
        return model.value;
      },
      label: 'Enable notifications',
      subtitle: 'Receive desktop alerts',
      inputId: 'audit-checkbox-id',
      name: 'notify',
      inputTestId: 'audit-checkbox',
      'onUpdate:modelValue': onUpdate,
      onChange
    });
    mountedApp.mount(mountHost);
    await nextTick();

    const input = mountHost.querySelector('[data-testid="audit-checkbox"]');
    expect(input).toBeTruthy();
    expect(input.type).toBe('checkbox');
    expect(input.id).toBe('audit-checkbox-id');
    expect(input.name).toBe('notify');
    expect(input.checked).toBe(false);
    expect(mountHost.textContent).toContain('Enable notifications');
    expect(mountHost.textContent).toContain('Receive desktop alerts');

    input.checked = true;
    input.dispatchEvent(new Event('change', {bubbles: true}));
    await nextTick();

    expect(onUpdate).toHaveBeenCalledWith(true);
    expect(onChange).toHaveBeenCalledWith(true, expect.any(Event));
    expect(model.value).toBe(true);

    // Mount toggle variant
    mountedApp.unmount();
    mountedApp = createVaporApp(StandardCheckbox, {
      checked: true,
      variant: 'toggle',
      label: 'Show badge',
      inputTestId: 'audit-toggle'
    });
    mountedApp.mount(mountHost);
    await nextTick();

    expect(mountHost.querySelector('.standard-checkbox.is-toggle.is-checked')).toBeTruthy();
    expect(mountHost.querySelector('.standard-checkbox-toggle-thumb')).toBeTruthy();
    expect(mountHost.querySelector('[data-testid="audit-toggle"]').getAttribute('role')).toBe('switch');
  });

  it('compiles and mounts StandardRadio in Pure Vapor + Pug with zero hardcoded hex colors', async() => {
    const filePath = join(ROOT, 'src/vue/common/StandardRadio.vue');
    const source = readFileSync(filePath, 'utf8');
    const {descriptor, errors} = parse(source, {filename: filePath});

    expect(errors).toEqual([]);
    expect(Boolean(descriptor.scriptSetup)).toBe(true);
    expect(descriptor.template?.lang).toBe('pug');
    expect(compileScript(descriptor, {id: 'standard-radio'}).content).toBeTruthy();

    const templateResult = compileTemplate({
      source: descriptor.template.content,
      filename: filePath,
      id: 'standard-radio',
      preprocessLang: 'pug',
      compilerOptions: {mode: 'module', vapor: true}
    });
    expect(templateResult.errors).toEqual([]);

    const styleContent = descriptor.styles.map((style) => style.content).join('\n');
    expect(styleContent).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(styleContent).toContain('--ds-accent-telegram');
    expect(styleContent).toContain('--ds-radius-round');

    mountHost = document.createElement('div');
    document.body.append(mountHost);

    const model = ref('all');
    const onUpdate = vi.fn((val) => {
      model.value = val;
    });
    const onChange = vi.fn();

    mountedApp = createVaporApp(StandardRadio, {
      get modelValue() {
        return model.value;
      },
      value: 'contacts',
      name: 'privacy-scope',
      label: 'My Contacts',
      subtitle: 'Only saved contacts',
      inputId: 'audit-radio-id',
      inputTestId: 'audit-radio',
      'onUpdate:modelValue': onUpdate,
      onChange
    });
    mountedApp.mount(mountHost);
    await nextTick();

    const input = mountHost.querySelector('[data-testid="audit-radio"]');
    expect(input).toBeTruthy();
    expect(input.type).toBe('radio');
    expect(input.name).toBe('privacy-scope');
    expect(input.value).toBe('contacts');
    expect(input.checked).toBe(false);
    expect(mountHost.querySelector('.standard-radio-circle')).toBeTruthy();

    input.checked = true;
    input.dispatchEvent(new Event('change', {bubbles: true}));
    await nextTick();

    expect(onUpdate).toHaveBeenCalledWith('contacts');
    expect(onChange).toHaveBeenCalledWith('contacts', expect.any(Event));
    expect(model.value).toBe('contacts');
  });

  it('compiles and mounts StandardRange in Pure Vapor + Pug with progress track styling', async() => {
    const filePath = join(ROOT, 'src/vue/common/StandardRange.vue');
    const source = readFileSync(filePath, 'utf8');
    const {descriptor, errors} = parse(source, {filename: filePath});

    expect(errors).toEqual([]);
    expect(Boolean(descriptor.scriptSetup)).toBe(true);
    expect(descriptor.template?.lang).toBe('pug');
    expect(compileScript(descriptor, {id: 'standard-range'}).content).toBeTruthy();

    const templateResult = compileTemplate({
      source: descriptor.template.content,
      filename: filePath,
      id: 'standard-range',
      preprocessLang: 'pug',
      compilerOptions: {mode: 'module', vapor: true}
    });
    expect(templateResult.errors).toEqual([]);

    const styleContent = descriptor.styles.map((style) => style.content).join('\n');
    expect(styleContent).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(styleContent).toContain('--range-progress');
    expect(styleContent).toContain('--ds-accent-telegram');

    mountHost = document.createElement('div');
    document.body.append(mountHost);

    const model = ref(25);
    const onUpdate = vi.fn((val) => {
      model.value = val;
    });
    const onInput = vi.fn();
    const onChange = vi.fn();

    mountedApp = createVaporApp(StandardRange, {
      get modelValue() {
        return model.value;
      },
      min: 0,
      max: 100,
      step: 5,
      inputId: 'audit-range-id',
      inputTestId: 'audit-range',
      ariaLabel: 'Volume',
      ariaValueText: '25%',
      'onUpdate:modelValue': onUpdate,
      onInput,
      onChange
    });
    mountedApp.mount(mountHost);
    await nextTick();

    const wrap = mountHost.querySelector('.standard-range');
    const input = mountHost.querySelector('[data-testid="audit-range"]');
    expect(wrap.style.getPropertyValue('--range-progress')).toBe('25%');
    expect(input).toBeTruthy();
    expect(input.type).toBe('range');
    expect(input.getAttribute('aria-label')).toBe('Volume');
    expect(input.getAttribute('aria-valuetext')).toBe('25%');

    input.value = '60';
    input.dispatchEvent(new Event('input', {bubbles: true}));
    input.dispatchEvent(new Event('change', {bubbles: true}));
    await nextTick();

    expect(onUpdate).toHaveBeenCalledWith(60);
    expect(onInput).toHaveBeenCalledWith(60, expect.any(Event));
    expect(onChange).toHaveBeenCalledWith(60, expect.any(Event));
    expect(model.value).toBe(60);
  });

  it('compiles and mounts StandardDateTimeInput in Pure Vapor + Pug with icon and clear button', async() => {
    const filePath = join(ROOT, 'src/vue/common/StandardDateTimeInput.vue');
    const source = readFileSync(filePath, 'utf8');
    const {descriptor, errors} = parse(source, {filename: filePath});

    expect(errors).toEqual([]);
    expect(Boolean(descriptor.scriptSetup)).toBe(true);
    expect(descriptor.template?.lang).toBe('pug');
    expect(compileScript(descriptor, {id: 'standard-datetime'}).content).toBeTruthy();

    const templateResult = compileTemplate({
      source: descriptor.template.content,
      filename: filePath,
      id: 'standard-datetime',
      preprocessLang: 'pug',
      compilerOptions: {mode: 'module', vapor: true}
    });
    expect(templateResult.errors).toEqual([]);

    const styleContent = descriptor.styles.map((style) => style.content).join('\n');
    expect(styleContent).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(styleContent).toContain('--ds-surface-subtle');
    expect(styleContent).toContain('--ds-ring-accent');

    mountHost = document.createElement('div');
    document.body.append(mountHost);

    const model = ref('2026-05-01');
    const onUpdate = vi.fn((val) => {
      model.value = val;
    });
    const onClear = vi.fn();

    mountedApp = createVaporApp(StandardDateTimeInput, {
      get modelValue() {
        return model.value;
      },
      type: 'date',
      label: 'Start date',
      clearable: true,
      inputId: 'audit-date-id',
      inputTestId: 'audit-date',
      clearTestId: 'audit-date-clear',
      'onUpdate:modelValue': onUpdate,
      onClear
    });
    mountedApp.mount(mountHost);
    await nextTick();

    const input = mountHost.querySelector('[data-testid="audit-date"]');
    const clearBtn = mountHost.querySelector('[data-testid="audit-date-clear"]');
    expect(mountHost.querySelector('.standard-datetime-icon')?.textContent.trim().length).toBeGreaterThan(0);
    expect(input).toBeTruthy();
    expect(input.type).toBe('date');
    expect(input.value).toBe('2026-05-01');
    expect(clearBtn).toBeTruthy();

    input.value = '2026-06-15';
    input.dispatchEvent(new Event('change', {bubbles: true}));
    await nextTick();
    expect(onUpdate).toHaveBeenCalledWith('2026-06-15');

    clearBtn.click();
    await nextTick();
    expect(onUpdate).toHaveBeenLastCalledWith('');
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('guards all src/components and src/vue templates against raw search, checkbox, radio, date/time, and unstyled range inputs', () => {
    const vueFiles = [
      ...listVueFilesRecursive('src/components'),
      ...listVueFilesRecursive('src/vue')
    ].filter((relPath) => !relPath.startsWith('src/vue/common/'));

    const rawSearch = [];
    const rawCheckbox = [];
    const rawRadio = [];
    const rawDateTime = [];
    const rawRange = [];

    for(const relPath of vueFiles) {
      const source = readFileSync(join(ROOT, relPath), 'utf8');
      const templateMatch = source.match(/<template[^>]*>([\s\S]*?)<\/template>/);
      if(!templateMatch) {
        continue;
      }
      const lines = templateMatch[1].split('\n');
      for(let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const ctxAround = lines.slice(Math.max(0, i - 4), Math.min(lines.length, i + 4)).join('\n');
        const ctxBefore = lines.slice(Math.max(0, i - 3), i + 1).join('\n');

        if(/type=["']search["']/.test(line)) {
          rawSearch.push(`${relPath}:${i + 1}`);
        }
        if(/type=["']checkbox["']/.test(line) && !line.includes('checkbox-field-input') && !ctxAround.includes('checkbox-field')) {
          rawCheckbox.push(`${relPath}:${i + 1}`);
        }
        if(/type=["']radio["']/.test(line) && !ctxAround.includes('radio-field')) {
          rawRadio.push(`${relPath}:${i + 1}`);
        }
        if(/type=["'](date|datetime-local|time)["']/.test(line) && !ctxBefore.includes('StandardDateTimeInput')) {
          rawDateTime.push(`${relPath}:${i + 1}`);
        }
        if(/type=["']range["']/.test(line) && !line.includes('progress-line__seek') && !ctxBefore.includes('progress-line__seek') && !ctxBefore.includes('styles.InputWrapper')) {
          rawRange.push(`${relPath}:${i + 1}`);
        }
      }
    }

    expect(rawSearch).toEqual([]);
    expect(rawCheckbox).toEqual([]);
    expect(rawRadio).toEqual([]);
    expect(rawDateTime).toEqual([]);
    expect(rawRange).toEqual([]);
  });
});
