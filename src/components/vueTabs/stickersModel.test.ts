import type {StickerSetCovered} from '@layer';
import {filterStickerSets, getStickerSetButtonState} from '@components/vueTabs/stickersModel';

function covered(title: string, installed_date?: number): StickerSetCovered {
  return {
    _: 'stickerSetCovered',
    set: {
      _: 'stickerSet',
      id: 1,
      access_hash: 1,
      title,
      short_name: title.toLowerCase(),
      count: 1,
      hash: 1,
      installed_date
    },
    pFlags: {}
  } as unknown as StickerSetCovered;
}

describe('stickersModel', () => {
  it('filters featured sets by title without changing the source list', () => {
    const sets = [covered('Animals'), covered('Memes')];
    expect(filterStickerSets(sets, 'eme')).toHaveLength(1);
    expect(filterStickerSets(sets, 'eme')[0].title).toBe('Memes');
    expect(filterStickerSets(sets, '')).toHaveLength(2);
  });

  it('exposes the existing install-state labels', () => {
    expect(getStickerSetButtonState(covered('Animals').set)).toEqual({installed: false, label: 'Stickers.SearchAdd'});
    expect(getStickerSetButtonState(covered('Animals', 1).set)).toEqual({installed: true, label: 'Stickers.SearchAdded'});
  });
});
