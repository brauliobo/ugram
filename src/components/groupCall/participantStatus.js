import replaceContent from '@helpers/dom/replaceContent';
import setInnerHTML from '@helpers/dom/setInnerHTML';
import { i18n } from '@lib/langPack';
import { GROUP_CALL_PARTICIPANT_MUTED_STATE } from '.';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import Icon from '@components/icon';
const className = 'group-call-participant-status';
export default class GroupCallParticipantStatusElement {
    constructor(withIcons) {
        this.withIcons = withIcons;
        this.container = document.createElement('div');
        this.container.classList.add(className + '-container');
    }
    setState(state, participant) {
        const states = GROUP_CALL_PARTICIPANT_MUTED_STATE;
        const icons = this.withIcons.filter((type) => !!participant[type]).map((type) => {
            const iconClassName = `${type === 'presentation' ? 'listscreenshare' : 'videocamera_filled'}`;
            const i = Icon(iconClassName, className + '-icon', className + '-icon-' + type);
            return i;
        });
        let element2, actionClassName;
        if (state === states.MUTED_FOR_ME) {
            element2 = i18n('VoiceChat.Status.MutedForYou');
            actionClassName = 'is-muted';
        }
        else if (state === states.UNMUTED) {
            element2 = i18n('VoiceChat.Status.Speaking');
            actionClassName = 'is-speaking';
        }
        else if (state === states.HAND) {
            element2 = i18n('VoiceChat.Status.WantsSpeak');
            actionClassName = 'is-waiting';
        }
        else if (participant.about && !icons.length) {
            setInnerHTML(this.container, wrapEmojiText(participant.about));
            return;
        }
        else {
            element2 = i18n('VoiceChat.Status.Listening');
            actionClassName = 'is-listening';
        }
        const span = document.createElement('span');
        span.classList.add(className, actionClassName);
        span.append(...icons, element2);
        replaceContent(this.container, span);
    }
}
