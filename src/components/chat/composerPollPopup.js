import SolidJSHotReloadGuardProvider from '@lib/solidjs/hotReloadGuardProvider';
import {openCreatePollPopup} from '@components/popups/createPoll';

export default function openComposerPollPopup(props) {
  openCreatePollPopup(props, SolidJSHotReloadGuardProvider);
}
