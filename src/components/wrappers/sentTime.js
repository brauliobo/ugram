import backend from '@backend';
import { formatDateAccordingToTodayNew } from '@helpers/date';
export default function wrapSentTime(message) {
    const el = document.createElement('span');
    el.classList.add('sent-time');
    el.append(formatDateAccordingToTodayNew(new Date(backend.model.message.date(message) * 1000)));
    return el;
}
