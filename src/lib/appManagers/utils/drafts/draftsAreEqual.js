import deepEqual from '@helpers/object/deepEqual';
import repliesAreEqual from '@appManagers/utils/messages/repliesAreEqual';
export default function draftsAreEqual(draft1, draft2) {
    return deepEqual(draft1, draft2, ['date', 'reply_to']) &&
        repliesAreEqual(draft1 === null || draft1 === void 0 ? void 0 : draft1.reply_to, draft2 === null || draft2 === void 0 ? void 0 : draft2.reply_to);
}
