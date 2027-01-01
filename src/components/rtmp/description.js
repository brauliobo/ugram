import { numberThousandSplitterForWatching } from '@helpers/number/numberThousandSplitter';
import RTMP_STATE from '@lib/calls/rtmpState';
import I18n, { i18n } from '@lib/langPack';
import backend from '@backend';
export default class RtmpDescriptionElement {
    constructor(appendTo, appendLiveTo) {
        this.appendTo = appendTo;
        this.appendLiveTo = appendLiveTo;
        this.descriptionIntl = new I18n.IntlElement({
            key: 'VoiceChat.Status.Connecting'
        });
        this.descriptionIntl.element.classList.add('rtmp-description');
        this.liveTextElement = i18n('Rtmp.MediaViewer.Live');
    }
    detach() {
        this.descriptionIntl.element.remove();
        this.liveTextElement.remove();
    }
    update(instance) {
        let key, args;
        if (instance.state !== RTMP_STATE.PLAYING) {
            key = 'VoiceChat.Status.Connecting';
        }
        else {
            key = 'Rtmp.Watching';
            args = [numberThousandSplitterForWatching(backend.model.call.participantsCount(instance.call))];
        }
        const { descriptionIntl } = this;
        descriptionIntl.compareAndUpdate({
            key,
            args
        });
        if (!this.descriptionIntl.element.parentElement) {
            this.appendTo.append(this.descriptionIntl.element);
        }
        if (!this.liveTextElement.parentElement) {
            this.appendLiveTo.append(this.liveTextElement);
        }
    }
}
