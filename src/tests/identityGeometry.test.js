import {calculateOpticalGlyphOffset} from '@helpers/identityGeometry';

describe('identity geometry', () => {
  test('centers glyph ink from advance, sidebearing and baseline metrics', () => {
    expect(calculateOpticalGlyphOffset({
      width: 12,
      actualBoundingBoxLeft: 1,
      actualBoundingBoxRight: 9,
      actualBoundingBoxAscent: 8,
      actualBoundingBoxDescent: 2,
      fontBoundingBoxAscent: 10,
      fontBoundingBoxDescent: 3
    })).toEqual({x: 2, y: -.5});
  });

  test('does not move a glyph whose ink and font boxes are balanced', () => {
    expect(calculateOpticalGlyphOffset({
      width: 10,
      actualBoundingBoxLeft: 0,
      actualBoundingBoxRight: 10,
      actualBoundingBoxAscent: 8,
      actualBoundingBoxDescent: 2,
      fontBoundingBoxAscent: 8,
      fontBoundingBoxDescent: 2
    })).toEqual({x: 0, y: 0});
  });
});
