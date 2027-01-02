import IS_CALL_SUPPORTED from '@environment/callSupport';
import IS_GROUP_CALL_SUPPORTED from '@environment/groupCallSupport';
import IS_LIVE_STREAM_SUPPORTED from '@environment/liveStreamSupport';
import {scheduleIdle} from '@helpers/schedulers';
import PopupElement from '@components/popups';
import {toastNew} from '@components/toast';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import backend, {BACKEND_EVENTS} from '@backend';

let stackPromise;
let loadedStack;
let imManagerRef;
let scheduled = false;

export function getLoadedCallsStack() {
  return loadedStack;
}

export function loadCallsStack(imManager = imManagerRef) {
  if(imManager) {
    imManagerRef = imManager;
  }
  if(stackPromise) {
    return stackPromise;
  }
  stackPromise = Promise.all([
    import('@lib/calls/callsController'),
    import('@lib/calls/groupCallsController'),
    import('@lib/calls/rtmpCallsController'),
    import('@components/topbarCall')
  ]).then(([
    {default: callsController},
    {default: groupCallsController},
    {default: rtmpCallsController},
    {default: createTopbarCall}
  ]) => {
    if(backend.supports('calls.group')) groupCallsController.construct();
    if(backend.supports('calls')) callsController.construct();
    if(IS_LIVE_STREAM_SUPPORTED && backend.supports('calls.livestream')) {
      rtmpCallsController.construct();
    }
    if(imManagerRef && !imManagerRef.topbarCall && (IS_CALL_SUPPORTED || IS_GROUP_CALL_SUPPORTED)) {
      imManagerRef.topbarCall = createTopbarCall();
      imManagerRef.columnEl?.append(imManagerRef.topbarCall.container);
    }
    if(IS_CALL_SUPPORTED) {
      callsController.addEventListener('rating', async(request) => {
        const {default: showCallRating} = await import('@components/popups/callRating');
        showCallRating(request);
      });
      callsController.addEventListener('instance', async({instance}) => {
        const {default: PopupCall} = await import('@components/call');
        const popup = PopupElement.createPopup(PopupCall, instance);
        instance.addEventListener('acceptCallOverride', () => {
          return imManagerRef.discardCurrentCall(instance.interlocutorUserId.toPeerId(), 'Call', undefined, instance)
            .then(() => {
              callsController.dispatchEvent('accepting', instance);
              return true;
            })
            .catch(() => false);
        });
        popup.addEventListener('close', () => {
          const currentCall = callsController.currentCall;
          if(currentCall && currentCall !== instance && !instance.wasTryingToJoin) {
            instance.hangUp('busy');
          }
        }, {once: true});
        popup.show();
      });
      callsController.addEventListener('incompatible', async(userId) => {
        toastNew({
          langPackKey: 'VoipPeerIncompatible',
          langPackArguments: [
            await wrapPeerTitle({peerId: userId.toPeerId()})
          ]
        });
      });
    }
    loadedStack = {callsController, groupCallsController, rtmpCallsController};
    return loadedStack;
  });
  return stackPromise;
}

export function scheduleCallsStackInit(imManager) {
  imManagerRef = imManager;
  if(scheduled) {
    return;
  }
  scheduled = true;
  const trigger = () => {
    void loadCallsStack(imManagerRef);
  };
  const offIncoming = backend.events.on(BACKEND_EVENTS.CALL_INCOMING, trigger);
  const offUpdate = backend.events.on(BACKEND_EVENTS.CALL_UPDATE, trigger);
  const offGroup = backend.events.on(BACKEND_EVENTS.GROUP_CALL_UPDATE, trigger);
  scheduleIdle(() => {
    offIncoming?.();
    offUpdate?.();
    offGroup?.();
    trigger();
  }, 4000);
}
