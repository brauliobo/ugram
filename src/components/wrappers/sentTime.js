import { formatDateAccordingToTodayNew } from '@helpers/date';
export default function wrapSentTime(message) {
    const el = document.createElement('span');
    el.classList.add('sent-time');
    el.append(formatDateAccordingToTodayNew(new Date(message.date * 1000)));
    return el;
}
