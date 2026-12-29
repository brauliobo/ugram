import fs from 'node:fs';
import path from 'node:path';
import {readFileOrBundle} from '@/tests/helpers/readSourceBundle';

const ROOT = process.cwd();
const TYPOGRAPHY_FILE = path.join(ROOT, 'src/scss/components/_typography.scss');
const TOKENS_FILE = path.join(ROOT, 'src/scss/components/_tokens.scss');
const CORE_FILES = [
  'src/scss/partials/_foldersSidebar.scss',
  'src/scss/partials/_row.scss',
  'src/scss/partials/_section.scss',
  'src/scss/partials/_sidebar.scss',
  'src/scss/partials/_inputSearch.scss',
  'src/scss/partials/_chatlist.scss',
  'src/scss/partials/_chatTopbar.scss',
  'src/scss/partials/_chatBubble.scss',
  'src/scss/partials/_quote.scss',
  'src/scss/partials/_document.scss',
  'src/scss/partials/_audio.scss',
  'src/scss/partials/_chat.scss',
  'src/scss/partials/_simpleMessageInput.scss',
  'src/scss/partials/_leftSidebar.scss',
  'src/scss/partials/_rightSidebar.scss',
  'src/scss/partials/_profile.scss',
  'src/scss/partials/popups/_popup.scss',
  'src/scss/partials/popups/_peer.scss'
];

const read = (file) => readFileOrBundle(file);

describe('centralized typography contract', () => {
  it('defines the complete desktop and responsive semantic role scale', () => {
    const source = fs.readFileSync(TYPOGRAPHY_FILE, 'utf8');
    const tokens = fs.readFileSync(TOKENS_FILE, 'utf8');
    const expectedTokens = {
      'text-xs': '.71875rem',
      'text-sm': '.78125rem',
      'text-base': '.8125rem',
      'text-md': '.875rem',
      'text-lg': '.8125rem',
      'text-xl': '1rem',
      'text-2xl': '1.25rem',
      'leading-tight': '.9375rem',
      'leading-snug': '1.125rem',
      'leading-normal': '1.1875rem',
      'leading-relaxed': '1.25rem',
      'leading-message': '1.28125rem',
      'leading-heading': '1.375rem',
      'leading-display': '1.5625rem'
    };
    for(const [name, value] of Object.entries(expectedTokens)) {
      expect(tokens).toContain(`--ds-${name}: ${value};`);
    }
    const expected = {
      caption: ['var(--ds-text-xs)', 'var(--ds-leading-tight)'],
      secondary: ['var(--ds-text-base)', 'var(--ds-leading-snug)'],
      body: ['var(--ds-text-md)', 'var(--ds-leading-normal)'],
      'row-title': ['var(--ds-text-md)', 'var(--ds-leading-snug)'],
      composer: ['var(--ds-text-md)', 'var(--ds-leading-relaxed)'],
      message: ['var(--ds-text-lg)', 'var(--ds-leading-message)'],
      topbar: ['var(--ds-text-lg)', 'var(--ds-leading-relaxed)'],
      heading: ['var(--ds-text-xl)', 'var(--ds-leading-heading)'],
      'profile-name': ['var(--ds-text-xl)', 'var(--ds-leading-heading)'],
      display: ['var(--ds-text-2xl)', 'var(--ds-leading-display)']
    };
    for(const [role, [size, leading]] of Object.entries(expected)) {
      expect(source).toContain(`--type-${role}-size: ${size}`);
      expect(source).toContain(`--type-${role}-leading: ${leading}`);
    }
    expect(tokens).toContain('--ds-root-font-size: 16px;');
    expect(source).toContain('font-size: var(--ds-root-font-size)');
    expect(source).toContain('@include respond-to(handhelds)');
    expect(source).toContain('--messages-text-size: var(--type-message-size)');
    expect(source).toContain('small {\n  font-size: var(--type-caption-size)');
  });

  it('removes the legacy numeric scale and keeps core readable text semantic', () => {
    const allScss = fs.readdirSync(path.join(ROOT, 'src'), {recursive: true})
      .filter((file) => file.endsWith('.scss'))
      .map((file) => read(path.join('src', file)))
      .join('\n');
    expect(allScss).not.toMatch(/--font-size-(?:10|11|12|13|14|15|16|18|20|24)\b/);
    expect(allScss).not.toMatch(/--line-height-(?:11|12|13|14|15|16|18|20|24)\b/);
    expect(allScss).not.toContain('small { font-size: 75%; }');

    for(const file of CORE_FILES) {
      const source = read(file).replaceAll(/\/\/[^\n]*/g, '');
      expect(source, file).not.toMatch(/font-size:\s*(?:10|11|12|13|14|15|16|17|18|19|20|21|22|23|24)px/);
    }
  });
});
