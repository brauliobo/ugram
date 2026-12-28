import {readdirSync, readFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {compileScript, compileTemplate, parse} from '@vue/compiler-sfc';
import {createVaporApp, nextTick, ref} from 'vue';
import {afterEach, describe, expect, it, vi} from 'vitest';
import StandardSearchInput from '@/vue/common/StandardSearchInput.vue';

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
    expect(descriptor.scriptSetup?.attrs?.vapor).toBe(true);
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
});
