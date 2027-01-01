import {i18n} from '@lib/langPack';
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

const describeReport = (result) => {
  const kind = backend.model.message.reportResultKind(result);
  const hasReported = kind === ReportResultKind.REPORTED;
  const hasHidden = kind === ReportResultKind.ADS_HIDDEN;
  return {
    ...result,
    askComment: kind === ReportResultKind.ADD_COMMENT,
    optional: backend.model.message.isReportOptionOptional(result),
    terminal: hasReported || hasHidden ? {hasReported} : undefined
  };
};

export default function showReportAdPopup(type, request, onAdHide, onError, initial) {
  return showReportDialog(type, async(...args) => describeReport(await request(...args)), onAdHide, onError, initial);
}

function showReportDialog(type, report, onAdHide, onError, initial) {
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
    const {terminal} = reportResult;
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

const reasons = {
  spam: 'ReportChatSpam',
  violence: 'ReportChatViolence',
  pornography: 'ReportChatPornography',
  childAbuse: 'ReportChatChild',
  copyright: 'ReportChatCopyright',
  fake: 'ReportChatFakeAccount',
  illegalDrugs: 'ReportChatIllegalDrugs',
  personalDetails: 'ReportChatPersonalDetails',
  other: 'ReportChatOther'
};

export function showProfileReport(peerId, photo) {
  showReportDialog(photo ? 'photo' : 'profile', async(reason, comment) => {
    if(!reason.length) {
      return {options: Object.entries(reasons).map(([option, key]) => ({option, text: i18n(key).textContent}))};
    }
    if(comment === undefined) return {option: reason, askComment: true, optional: reason !== 'other'};
    const sent = photo ?
      await backend.messages.reportProfilePhoto({peerId, photo, reason, comment}) :
      await backend.messages.reportProfile({peerId, reason, comment});
    if(!sent) throw new Error('REPORT_NOT_SENT');
  });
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
