import {getFolderTitle, getIconForFilter} from '@components/sidebarLeft/foldersSidebarContent/utils';

function makeFilter(pFlags, extra = {}) {
  return {
    id: 7,
    pFlags,
    title: {_: 'textWithEntities', text: 'Folder', entities: []},
    ...extra
  };
}

describe('folder icon mapping', () => {
  test('uses the real folder glyph for generic and mixed folders', () => {
    expect(getIconForFilter(makeFilter({}))).toBe('folder');
    expect(getIconForFilter(makeFilter({contacts: true, groups: true}))).toBe('folder');
  });

  test('maps server emoticons to native icons or preserves emoji icons', () => {
    expect(getIconForFilter(makeFilter({}, {emoticon: '🤖'}))).toBe('bot_filled');
    expect(getIconForFilter(makeFilter({}, {emoticon: '👥'}))).toBe('group_filled');
    expect(getFolderTitle(makeFilter({}, {emoticon: '🌹'})).emojiIcon).toBe('🌹');
    expect(getFolderTitle(makeFilter({}, {emoticon: '❤'})).emojiIcon).toBe('❤️');
    expect(getFolderTitle(makeFilter({}, {emoticon: '🤖'})).emojiIcon).toBeUndefined();
  });

  test('maps private-only and unread-only folders to matching icons', () => {
    expect(getIconForFilter(makeFilter({contacts: true, non_contacts: true}))).toBe('person');
    expect(getIconForFilter(makeFilter({contacts: true, groups: true, exclude_read: true}))).toBe('messageunread');
  });
});
