import CreatePollPopup from '@components/popups/createPoll/CreatePollPopup.vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import {VueRegionMode} from '@/vue';
import rootScope from '@lib/rootScope';
import {markRaw} from 'vue';
import {CreatePollController} from './controller';
import {hasMeaningfulChanges} from './model';

export function openCreatePollPopup(props) {
  const pollController = new CreatePollController({
    ...props,
    isPremium: rootScope.premium,
    managers: props.managers || rootScope.managers
  });
  const popup = createVuePopup({
    animateApp: props.animateApp,
    className: 'popup-create-poll-native',
    closable: true,
    layoutComponent: CreatePollPopup,
    layoutProps: {pollController: markRaw(pollController), selectMedia: props.selectMedia},
    managers: pollController.managers,
    mode: VueRegionMode.PURE_VAPOR,
    navigation: props.navigation,
    rtl: props.rtl,
    showAvatar: false,
    testId: props.testId || 'create-poll-popup',
    titleLangKey: 'NewPoll'
  });
  const closeImmediately = popup.requestClose.bind(popup);
  let confirmationOpen = false;
  popup.requestClose = () => {
    if(!hasMeaningfulChanges(pollController.model.state)) return closeImmediately();
    if(confirmationOpen) return false;
    confirmationOpen = true;
    void import('@components/confirmationPopup').then(({default: confirmationPopup}) => confirmationPopup({
        titleLangKey: 'CancelPollAlertTitle',
        descriptionLangKey: 'CancelPollAlertText',
        button: {langKey: 'Discard', isDanger: true}
      }))
      .then(() => popup.forceHide())
      .catch(() => {})
      .finally(() => confirmationOpen = false);
    return false;
  };
  popup.show();
  return popup;
}
