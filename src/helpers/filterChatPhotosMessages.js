import forEachReverse from '@helpers/array/forEachReverse';
export default function filterChatPhotosMessages(value) {
    forEachReverse(value.messages, (message, idx, arr) => {
        var _a;
        // * the message can be missing when its mid was resolved from a storage that doesn't have it
        if (!((_a = message === null || message === void 0 ? void 0 : message.action) === null || _a === void 0 ? void 0 : _a.photo)) {
            arr.splice(idx, 1);
            if (value.count !== undefined) {
                --value.count;
            }
        }
    });
}
