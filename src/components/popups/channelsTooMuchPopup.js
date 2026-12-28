import {mountVueRegion} from '@/vue';
import ChannelsTooMuchPopup from '@components/popups/ChannelsTooMuchPopup.vue';
import showLimitPopup from '@components/popups/limit';
import deferredPromise from '@helpers/cancellablePromise';
import {i18n} from '@lib/langPack';
import rootScope from '@lib/rootScope';

export async function showChannelsTooMuchPopup() {
  const inactiveChannels = await rootScope.managers.appChatsManager.getInactiveChannels();
  const deferred = deferredPromise();

  showLimitPopup('channels', async(popup) => {
    const mainButton = popup.buttons[0];
    const mainButtonChildren = [...mainButton.element.children];
    const mainButtonCallback = mainButton.callback;

    const host = document.createElement('div');
    host.style.display = 'contents';
    popup.body.append(host);

    const mounted = mountVueRegion({
      component: ChannelsTooMuchPopup,
      target: host,
      props: {
        inactiveChannels,
        onSelectionChange: (value, selector) => {
          if(!value) {
            mainButton.element.replaceChildren(...mainButtonChildren);
            mainButton.callback = mainButtonCallback;
          } else {
            mainButton.element.replaceChildren(i18n('LeaveCommunities', [value]));
            mainButton.callback = async() => {
              const peerIds = selector.getSelected();
              for(const peerId of peerIds) {
                await rootScope.managers.appChatsManager.leave(peerId.toChatId());
              }
              deferred.resolve();
            };
          }
        },
        onFirstRender: () => {
          popup.show();
        }
      }
    });

    popup.addEventListener('closeAfterTimeout', () => {
      deferred.reject();
      mounted.unmount();
    });
  });

  return deferred;
}
