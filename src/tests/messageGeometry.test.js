import {
  calculateMessageGeometry,
  getMessageGeometryCssVariables,
  getMessageTargets,
  MESSAGE_GEOMETRY
} from '@/ugram/ux/messageGeometry';

describe('message geometry policy', () => {
  test('owns the native-scaled desktop and mobile targets', () => {
    expect(MESSAGE_GEOMETRY.desktop).toMatchObject({
      bubbleMax: 540,
      bubbleMin: 200,
      captionMin: 400,
      fileMin: 335,
      gifMax: 400,
      mediaMax: 540,
      roundMax: 300,
      stickerMax: 280
    });
    expect(MESSAGE_GEOMETRY.mobile).toMatchObject({
      bubbleMax: 340,
      bubbleMin: 96,
      gifMax: 320,
      mediaMax: 340,
      roundMax: 240,
      stickerMax: 180
    });
  });

  test.each([
    ['desktop', 1440, 1204],
    ['tablet', 768, 744],
    ['mobile', 390, 374]
  ])('calculates the %s lane from available pane width', (screen, paneWidth, expected) => {
    expect(calculateMessageGeometry({paneWidth, screen}).laneWidth).toBe(expected);
  });

  test('scales typography and geometry from the same authoritative setting', () => {
    const targets = getMessageTargets('desktop', 20);
    expect(targets).toMatchObject({
      bubbleMax: 675,
      bubbleMin: 250,
      captionMin: 500,
      fileMin: 419,
      gifMax: 500,
      mediaMax: 675,
      roundMax: 375,
      stickerMax: 350
    });
  });

  test('bounds every width-bearing target to a narrow mobile lane', () => {
    const geometry = calculateMessageGeometry({paneWidth: 320, screen: 'mobile'});
    expect(geometry).toMatchObject({
      bubbleMax: 304,
      captionMin: 304,
      fileMin: 304,
      laneWidth: 304,
      mediaMax: 304
    });
    expect(getMessageGeometryCssVariables(geometry)['--message-lane-width']).toBe('304px');
  });
});
