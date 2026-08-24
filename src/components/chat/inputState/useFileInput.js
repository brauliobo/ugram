import { createEffect, createMemo, on } from 'solid-js';
export default function useFileInput({ instance, store }) {
    const isMultiple = createMemo(() => !store.isEditing && !store.isSuggesting);
    createEffect(() => {
        if (!instance.fileInput)
            return;
        instance.fileInput.multiple = isMultiple();
    });
    createEffect(on(() => store.isEditing, (isEditing) => {
        instance.attachMenu.feedProps({
            isEditing: isEditing
        });
    }, {
        defer: true
    }));
}
