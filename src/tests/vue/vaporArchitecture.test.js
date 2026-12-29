import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import {relative, resolve} from 'node:path';
import {compileScript, compileTemplate, parse} from '@vue/compiler-sfc';
import {createVaporApp, vaporInteropPlugin} from 'vue';
import VaporRootShell from '@/vue/VaporRootShell.vue';
import {
  VueRegionMode,
  createVueRegionApp,
  mountVue,
  mountVueRegion
} from '@/vue/bootstrap';

const rootDirectory = process.cwd();
const srcDirectory = resolve(rootDirectory, 'src');
const bootstrapPath = resolve(srcDirectory, 'vue/bootstrap.js');
const shellPath = resolve(srcDirectory, 'vue/VaporRootShell.vue');
const fixturePath = resolve(srcDirectory, 'vue/VaporPugFixture.vue');
const productionSmokePath = resolve(srcDirectory, 'vue/CoexistenceSmoke.vue');
const viteConfigPath = resolve(rootDirectory, 'vite.config.mjs');
const appFactoryImport = /import\s*{[^}]*\b(?:create(?:Vapor)?App|vaporInteropPlugin)\b[^}]*}\s*from\s*['"]vue(?:\/[^'"]*)?['"]/s;
const interopImport = /import\s*{[^}]*\bvaporInteropPlugin\b[^}]*}\s*from\s*['"]vue(?:\/[^'"]*)?['"]/s;
const NON_PRODUCTION_FIXTURES = new Set([
  'src/vue/VaporPugFixture.vue'
]);

vi.mock('vue', async(importOriginal) => {
  const vue = await importOriginal();
  const createMockApp = (component, props) => {
    const mountedComponent = {
      component: props.component,
      props: props.componentProps
    };

    return {
      component,
      mountedComponent,
      props,
      mount: vi.fn(() => ({
        getMountedComponent: () => mountedComponent
      })),
      unmount: vi.fn(),
      use: vi.fn().mockReturnThis()
    };
  };

  return {
    ...vue,
    createVaporApp: vi.fn(createMockApp),
    vaporInteropPlugin: {install: vi.fn()}
  };
});

function getTrackedSrcFiles() {
  return execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'src'], {
    cwd: rootDirectory,
    encoding: 'utf8'
  }).trim().split('\n');
}

function getAllVueFiles() {
  return getTrackedSrcFiles()
    .filter((path) => path.endsWith('.vue'))
    .map((path) => resolve(process.cwd(), path))
    .filter(existsSync);
}

function getProductionSourceFiles() {
  return getTrackedSrcFiles()
    .filter((path) => /\.(?:js|mjs|ts|tsx|vue)$/.test(path))
    .filter((path) => !/(?:^|\/)tests\//.test(path) && !/\.(?:test|spec)\./.test(path))
    .filter((path) => !NON_PRODUCTION_FIXTURES.has(path))
    .map((path) => resolve(process.cwd(), path))
    .filter(existsSync);
}

function compileVaporSfc(path, id) {
  const source = readFileSync(path, 'utf8');
  const {descriptor, errors} = parse(source, {filename: path});
  const script = compileScript(descriptor, {id, vapor: true});
  const template = compileTemplate({
    filename: path,
    id,
    preprocessLang: descriptor.template.lang,
    source: descriptor.template.content,
    vapor: true
  });

  return {descriptor, errors, script, template};
}

describe('Vue Vapor architecture', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('enables Vapor compilation as the production default', () => {
    const viteConfig = readFileSync(viteConfigPath, 'utf8');

    expect(viteConfig).toMatch(/vuePlugin\(\{\s*compiler:\s*vueCompilerSfc,\s*features:\s*\{\s*vapor:\s*true\s*\}\s*\}\)/);
  });

  it('does not carry per-component VDOM compiler exceptions', () => {
    const viteConfig = readFileSync(viteConfigPath, 'utf8');

    expect(viteConfig).not.toContain('VDOM_COMPILER_EXCEPTIONS');
    expect(viteConfig).not.toContain('isVdomCompilerException');
  });

  it('only globally forces SFC shapes supported by the Vapor compiler', () => {
    const bareScripts = getAllVueFiles()
      .filter((path) => {
        const {descriptor, errors} = parse(readFileSync(path, 'utf8'), {filename: path});

        return errors.length > 0 || (Boolean(descriptor.script) && !descriptor.scriptSetup);
      })
      .map((path) => relative(process.cwd(), path))
      .sort();

    const incompatible = getProductionSourceFiles()
      .filter((path) => path.endsWith('.vue'))
      .filter((path) => {
        const {descriptor, errors} = parse(readFileSync(path, 'utf8'), {filename: path});

        return errors.length > 0 || !descriptor.scriptSetup;
      })
      .map((path) => relative(process.cwd(), path))
      .sort();

    expect(bareScripts).toEqual([]);
    expect(incompatible).toEqual([]);
  });

  it('forbids VDOM-only template globals ($slots, $attrs, $emit) in Vapor SFC templates', () => {
    const violations = getAllVueFiles()
      .filter((path) => {
        const {descriptor} = parse(readFileSync(path, 'utf8'), {filename: path});
        const tpl = descriptor.template?.content || '';
        return /\$slots\b|\$attrs\b|\$emit\s*\(/.test(tpl);
      })
      .map((path) => relative(process.cwd(), path))
      .sort();

    expect(violations).toEqual([]);
  });

  it('does not declare redundant per-file vapor attributes on any SFC in src/', () => {
    const redundantVapor = getAllVueFiles()
      .filter((path) => {
        const source = readFileSync(path, 'utf8');
        const {descriptor} = parse(source, {filename: path});

        return /<script[^>]*\bvapor\b/.test(source) || Boolean(descriptor.vapor);
      })
      .map((path) => relative(process.cwd(), path))
      .sort();

    expect(redundantVapor).toEqual([]);
  });

  it('compiles the production root shell from Pug in Vapor mode', () => {
    const {descriptor, errors, script, template} = compileVaporSfc(shellPath, 'vapor-root-shell');

    expect(errors).toEqual([]);
    expect(Boolean(descriptor.scriptSetup)).toBe(true);
    expect(descriptor.vapor).toBeFalsy();
    expect(script.content).toContain('__vapor: true');
    expect(template.errors).toEqual([]);
    expect(template.code).toContain('export function render');
    expect(template.code).toContain('createDynamicComponent');
  });

  it('keeps the compiler-only Pug fixture separate from the production shell', () => {
    const {descriptor, errors, script, template} = compileVaporSfc(fixturePath, 'vapor-pug-fixture');

    expect(errors).toEqual([]);
    expect(Boolean(descriptor.scriptSetup)).toBe(true);
    expect(descriptor.vapor).toBeFalsy();
    expect(script.content).toContain('__vapor: true');
    expect(template.errors).toEqual([]);
    expect(template.code).toContain('vapor-pug-fixture');
  });

  it('compiles the real production smoke shell as Vapor through the global default', () => {
    const {descriptor, errors, script, template} = compileVaporSfc(
      productionSmokePath,
      'production-vapor-smoke'
    );

    expect(errors).toEqual([]);
    expect(Boolean(descriptor.scriptSetup)).toBe(true);
    expect(descriptor.vapor).toBeFalsy();
    expect(script.content).toContain('__vapor: true');
    expect(template.errors).toEqual([]);
    expect(template.code).toContain('renderEffect');
    expect(template.code).toContain('vue-coexistence-smoke');
  });

  it('exports explicit region modes and app boundaries', () => {
    expect(VueRegionMode).toEqual({
      PURE_VAPOR: 'pure-vapor',
      VAPOR_WITH_VDOM: 'vapor-with-vdom'
    });
    expect(createVueRegionApp).toBeTypeOf('function');
    expect(mountVueRegion).toBeTypeOf('function');
    expect(mountVue).toBeTypeOf('function');
  });

  it('defaults native roots to pure Vapor without installing interop', () => {
    const component = {};
    const target = document.createElement('div');
    const pureApp = mountVueRegion({component, target}).app;

    expect(createVaporApp).toHaveBeenCalledWith(VaporRootShell, {
      component,
      componentProps: undefined
    });
    expect(pureApp.use).not.toHaveBeenCalled();
  });

  it('installs interop for explicitly mixed Vapor regions', () => {
    const component = {};
    const mixedApp = createVueRegionApp({
      mode: VueRegionMode.VAPOR_WITH_VDOM,
      component
    });

    expect(createVaporApp).toHaveBeenCalledWith(VaporRootShell, {
      component,
      componentProps: undefined
    });
    expect(mixedApp.use).toHaveBeenCalledWith(vaporInteropPlugin);
  });

  it('routes mountVue compatibility roots through Vapor VDOM interop', () => {
    const target = document.createElement('div');
    const component = {};
    const mounted = mountVue({component, target});

    expect(createVaporApp).toHaveBeenCalledWith(VaporRootShell, {
      component,
      componentProps: undefined
    });
    expect(mounted.app.use).toHaveBeenCalledWith(vaporInteropPlugin);
    expect(mounted.app.component).toBe(VaporRootShell);
    expect(mounted.instance.component).toBe(component);
    mounted.unmount();
  });

  it('keeps the VDOM interop plugin behind one centralized production boundary', () => {
    const violations = getProductionSourceFiles()
      .filter((path) => path !== bootstrapPath)
      .filter((path) => interopImport.test(readFileSync(path, 'utf8')))
      .map((path) => relative(process.cwd(), path))
      .sort();

    expect(violations).toEqual([]);
  });

  it('keeps Vue app factories centralized', () => {
    const violations = getProductionSourceFiles()
      .filter((path) => path !== bootstrapPath)
      .filter((path) => appFactoryImport.test(readFileSync(path, 'utf8')))
      .map((path) => relative(process.cwd(), path))
      .sort();

    expect(violations).toEqual([]);
  });
});
