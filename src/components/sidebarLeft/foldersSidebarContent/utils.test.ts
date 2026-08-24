import type {MyDialogFilter} from '@lib/storages/filters';
import {getIconForFilter} from '@components/sidebarLeft/foldersSidebarContent/utils';

function makeFilter(pFlags: Record<string, boolean>): MyDialogFilter {
  return {id: 7, pFlags} as MyDialogFilter;
}

describe('folder icon mapping', () => {
  test('uses the real folder glyph for generic and mixed folders', () => {
    expect(getIconForFilter(makeFilter({}))).toBe('folder');
    expect(getIconForFilter(makeFilter({contacts: true, groups: true}))).toBe('folder');
  });
});
