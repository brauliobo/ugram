import {mountVueRegion} from '@/vue';
import {ChatType} from '@components/chat/chatType';
import PopupElement from '@components/popups';
import ReportAdPopup from '@components/popups/ReportAdPopup.vue';
import {toastNew} from '@components/toast';
import preloadAnimatedEmojiSticker from '@helpers/preloadAnimatedEmojiSticker';
import {appImManager} from '@lib/appImManagerInstance';
import backend from '@backend';
import {BackendErrorKind, ReportResultKind} from '@backend/model';

const STICKER_EMOJI = '👮‍♀️';

const getTerminalState = (result) => {
  const kind = backend.model.message.reportResultKind(result);
  const hasReported = kind === ReportResultKind.REPORTED;
  const hasHidden = kind === ReportResultKind.ADS_HIDDEN;
  return hasReported || hasHidden ? {hasReported} : undefined;
};

export default function showReportAdPopup(type, report, onAdHide, onError, initial) {
  preloadAnimatedEmojiSticker(STICKER_EMOJI);

  const finishReport = (hasReported) => {
    onAdHide?.();
    toastNew({langPackKey: type === 'ad' ? (hasReported ? 'Ads.Reported' : 'AdHidden') : 'Reported2'});
  };

  // * returns whether the popup should hide, and toasts otherwise
  const handleError = (err, option, text) => {
    console.error('report error', err);
    if(onError?.(err, option, text)) {
      return true;
    }
    toastNew({langPackKey: 'Error.AnError'});
    return false;
  };

  const initialOption = initial?.option ?? new Uint8Array();
  const initialText = initial?.text;

  report(initialOption, initialText).then((reportResult) => {
    // * a seeded first request can complete the report right away
    const terminal = getTerminalState(reportResult);
    if(terminal) {
      finishReport(terminal.hasReported);
      return;
    }

    const popup = new PopupElement('popup-report-ad', {
      closable: false,
      overlayClosable: true,
      old: true
    });

    const host = document.createElement('div');
    host.style.display = 'contents';
    popup.container.replaceChildren(host);

    const mounted = mountVueRegion({
      component: ReportAdPopup,
      target: host,
      props: {
        type,
        initialResult: reportResult,
        report,
        getTerminalState,
        onFinish: finishReport,
        onError: handleError,
        onClose: () => popup.hide()
      }
    });

    popup.addEventListener('closeAfterTimeout', () => {
      mounted.unmount();
    });

    popup.show();
  }, (err) => {
    handleError(err, initialOption, initialText);
  });
}

export function showAdReport(sponsoredMessage, onAdHide) {
  showReportAdPopup(
    'ad',
    (option) => backend.messages.reportSponsored(backend.model.message.sponsoredDetails(sponsoredMessage)?.id, option),
    onAdHide
  );
}

export function showMessageReport(peerId, mids, onFinish) {
  showReportAdPopup(
    'message',
    (option, text) => backend.messages.report({peerId, messageIds: mids, option, comment: text}),
    onFinish
  );
}

export function showPeerReport(peerId) {
  let selecting = false;
  showReportAdPopup(
    'peer',
    (option, text) => backend.messages.report({peerId, messageIds: [], option, comment: text}),
    undefined,
    (err, option, text) => {
      if(backend.model.error.kind(err) !== BackendErrorKind.MESSAGE_REQUIRED) {
        return false;
      }
      // * the server wants specific messages for this report option,
      // * ask the user to select them like tdesktop does
      if(!selecting) {
        selecting = true;
        selectMessagesToReport(peerId, option, text);
      }
      return true;
    }
  );
}

// * continuation of a peer report after MESSAGE_ID_REQUIRED: re-sends the report
// * with the selected messages and the previously chosen option, the server
// * resumes the flow from there (comment step, next options or reported)
export function showSelectedMessagesReport(peerId, mids, option, text, onFinish) {
  showReportAdPopup(
    'peer',
    (opt, txt) => backend.messages.report({peerId, messageIds: mids, option: opt, comment: txt}),
    onFinish,
    undefined,
    {option, text}
  );
}

async function selectMessagesToReport(peerId, option, text) {
  const chat = appImManager.chat;
  if(chat?.peerId !== peerId || chat.type !== ChatType.Chat) {
    return;
  }
  chat.selection.enterReportSelection({option, text});
  toastNew({langPackKey: 'Report2SelectMessages'});
}

export function showStoryReport(peerId, ids, onFinish) {
  showReportAdPopup(
    'story',
    (option, text) => backend.stories.reportStory(peerId, ids, option, text),
    onFinish
  );
}
