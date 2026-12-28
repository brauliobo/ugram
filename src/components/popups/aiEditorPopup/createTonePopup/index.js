import CreateTonePopup from '@components/popups/aiEditorPopup/createTonePopup/CreateTonePopup.vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import {VueRegionMode} from '@/vue';
import {toastNew} from '@components/toast';
import rootScope from '@lib/rootScope';
import {createToneFormModel} from '@components/popups/aiEditorPopup/model';
import {getAiEditorLimits} from '@components/popups/aiEditorPopup/controller';
import shellStyles from '@/scss/modulePartials/tonePopupShell.module.scss';

export default async function showCreateTonePopup(options) {
  const managers = options.managers || rootScope.managers;
  const limits = await getAiEditorLimits(managers);
  const model = createToneFormModel({...options, limits});
  const popup = createVuePopup({
    className: `${shellStyles.popup} ai-tone-popup`,
    layoutComponent: CreateTonePopup,
    layoutProps: {
      errorLangKey: options.errorLangKey || 'AiEditor.NewStyle.Error',
      disableEmojiPicker: options.disableEmojiPicker,
      limits,
      model,
      onUnsupportedEmoji: () => toastNew({langPackKey: 'AiEditor.NewStyle.EmojiUnsupported'}),
      renderEmoji: options.renderEmoji,
      submitLangKey: options.submitLangKey || 'Create',
      titleLangKey: options.titleLangKey || 'AiEditor.NewStyle.Title'
    },
    managers,
    mode: VueRegionMode.PURE_VAPOR,
    rtl: options.rtl,
    testId: options.testId || 'create-tone-popup'
  });
  popup.show();
  return popup;
}
