import fs from 'node:fs';
import path from 'node:path';

function read(file) {
  return fs.readFileSync(path.resolve(process.cwd(), 'src/components/sidebarRight/tabs', file), 'utf8');
}

describe('native sidebar-right owners', () => {
  it('keeps boosts, poll results, saved music, and statistics on neutral DOM boundaries', () => {
    const source = ['boosts.js', 'pollResults.js', 'savedMusic.js', 'statistics.js'].map(read).join('\n');
    expect(source).not.toMatch(/solid-js|solid-js\/web|createSignal|createEffect|render\(|\.jsx/);
    expect(source).toContain('SliderSuperTab');
    expect(source).toContain('SliderSuperTabEventable');
  });
});
