import {describe, expect, it} from 'vitest';
import {parseStoryboardText} from '@components/mediaViewer/storyboard';

describe('media viewer storyboard', () => {
  it('parses the tdesktop storyboard map format into preview frames', () => {
    expect(parseStoryboardText([
      'storyboard.jpg',
      'width=320',
      'height=180',
      '0,0,0',
      '1.5,320,0',
      ''
    ].join('\n'))).toEqual({
      frameWidth: 320,
      frameHeight: 180,
      frames: [{time: 0, left: 0, top: 0}, {time: 1.5, left: 320, top: 0}]
    });
  });
});
