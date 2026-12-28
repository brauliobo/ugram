import ViewTonePopup from '@components/popups/aiEditorPopup/viewTonePopup/ViewTonePopup.vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import {VueRegionMode} from '@/vue';
import rootScope from '@lib/rootScope';
import {createViewToneModel} from '@components/popups/aiEditorPopup/model';
import {getAiEditorLimits} from '@components/popups/aiEditorPopup/controller';
import shellStyles from '@/scss/modulePartials/tonePopupShell.module.scss';

export default async function showViewTonePopup(options) {
  const managers = options.managers || rootScope.managers;
  const limits = await getAiEditorLimits(managers);
  const model = createViewToneModel({
    ...options,
    limits,
    fetchExample: (tone, number) => managers.aiTonesManager.fetchExample(tone, number),
    saveTone: (tone, unsave) => managers.aiTonesManager.saveTone(tone, unsave),
    deleteTone: (tone) => managers.aiTonesManager.deleteTone(tone.id.toString())
  });
  const popup = createVuePopup({
    className: `${shellStyles.popup} ai-tone-popup`,
    layoutComponent: ViewTonePopup,
    layoutProps: {...options, limits, model},
    managers,
    mode: VueRegionMode.PURE_VAPOR,
    rtl: options.rtl,
    testId: options.testId || 'view-tone-popup'
  });
  popup.show();
  return popup;
}
