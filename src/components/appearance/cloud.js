import {openAppearance} from '@components/appearance/open';
import CloudThemes from '@components/appearance/CloudThemes.vue';

export function openCloudThemes(slug) {
  return openAppearance({slug}, CloudThemes, 'Settings.CloudThemes');
}
