<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { createManagerAccess } from '@/vue/adapters';
import { getMiddleware } from '@helpers/middleware';
import wrapSingleEmoji from '@lib/richTextProcessor/wrapSingleEmoji';
import wrapSticker from '@components/wrappers/sticker';
const props = defineProps({
    docId: { type: [String, Number], required: false },
    emoji: { type: String, required: false },
    color: { type: String, required: true },
    size: { type: Number, required: true },
    dontAnimate: { type: Boolean, required: false }
});
const emit = defineEmits(["fail"]);
const element = ref();
const middleware = getMiddleware();
const emojiManager = createManagerAccess().get('appEmojiManager');
let renderGeneration = 0;
function renderEmoji(emoji) {
    if (!element.value)
        return;
    element.value.append(wrapSingleEmoji(emoji));
}
function renderDocument(generation, docId, doc) {
    return __awaiter(this, void 0, void 0, function* () {
        if (!doc || generation !== renderGeneration || !element.value) {
            if (generation === renderGeneration && !doc)
                emit('fail');
            return;
        }
        try {
            const result = yield wrapSticker({
                doc,
                div: element.value,
                group: 'none',
                width: props.size,
                height: props.size,
                play: !props.dontAnimate,
                loop: !props.dontAnimate,
                withThumb: false,
                middleware: middleware.get(),
                textColor: props.color
            });
            yield result.render;
            if (generation !== renderGeneration || doc.id !== docId)
                return;
        }
        catch (_a) {
            if (generation === renderGeneration)
                emit('fail');
        }
    });
}
function renderIcon() {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const generation = ++renderGeneration;
        middleware.clean();
        (_a = element.value) === null || _a === void 0 ? void 0 : _a.replaceChildren();
        if (props.emoji) {
            renderEmoji(props.emoji);
            return;
        }
        if (!props.docId)
            return;
        try {
            const doc = yield emojiManager.getCustomEmojiDocument(props.docId);
            yield renderDocument(generation, props.docId, doc);
        }
        catch (_b) {
            if (generation === renderGeneration)
                emit('fail');
        }
    });
}
watch(() => [props.docId, props.emoji, props.color, props.size, props.dontAnimate], renderIcon, { immediate: true });
onBeforeUnmount(() => {
    ++renderGeneration;
    middleware.destroy();
});
onMounted(() => {
    void renderIcon();
});</script>

<template lang="pug">
div.folders-sidebar__folder-item-animated-icon(ref="element")
</template>
