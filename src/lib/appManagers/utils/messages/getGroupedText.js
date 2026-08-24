import assumeType from '@helpers/assumeType';
export default function getGroupedText(messages) {
    let foundMessages = 0, message;
    for (const m of messages) {
        assumeType(m);
        if (m.message) {
            if (++foundMessages > 1)
                break;
            message = m;
        }
    }
    if (foundMessages > 1) {
        message = undefined;
    }
    return message;
}
