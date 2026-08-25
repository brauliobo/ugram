import {mediaEditorAdjustmentConfig} from '@components/mediaEditor/adjustmentConfig';
import {i18n} from '@lib/langPack';

const adjustmentLabelKeys = {
  brightness: 'MediaEditor.Adjustments.Brightness',
  contrast: 'MediaEditor.Adjustments.Contrast',
  enhance: 'MediaEditor.Adjustments.Enhance',
  fade: 'MediaEditor.Adjustments.Fade',
  grain: 'MediaEditor.Adjustments.Grain',
  highlights: 'MediaEditor.Adjustments.Highlights',
  saturation: 'MediaEditor.Adjustments.Saturation',
  shadows: 'MediaEditor.Adjustments.Shadows',
  sharpen: 'MediaEditor.Adjustments.Sharpen',
  vignette: 'MediaEditor.Adjustments.Vignette',
  warmth: 'MediaEditor.Adjustments.Warmth'
};

export const adjustmentsConfig = mediaEditorAdjustmentConfig.map(entry => ({
  ...entry,
  label: () => i18n(adjustmentLabelKeys[entry.key])
}));
