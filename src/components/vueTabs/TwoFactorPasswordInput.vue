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
const props = defineProps({
    modelValue: { type: String, required: true },
    name: { type: String, required: true },
    label: { type: null, required: false },
    labelText: { type: String, required: false },
    error: { type: Boolean, required: false },
    disabled: { type: Boolean, required: false },
    testId: { type: String, required: false }
});
const emit = defineEmits(["update:modelValue"]);
const host = ref();
let field;
function syncError() {
    if (!field)
        return;
    field.input.classList.toggle('error', !!props.error);
    field.input.toggleAttribute('disabled', !!props.disabled);
}
function syncLabel() {
    if (!field)
        return;
    field.options.label = props.label;
    field.options.labelText = props.labelText;
    field.setLabel();
}
function focus() {
    field === null || field === void 0 ? void 0 : field.input.focus();
}
function select() {
    field === null || field === void 0 ? void 0 : field.select();
}
defineExpose({ focus, select });
onMounted(() => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const { default: PasswordInputFieldClass } = yield import('@components/passwordInputField');
    field = new PasswordInputFieldClass({
        name: props.name,
        label: props.label,
        labelText: props.labelText,
        onRawInput: (value) => emit('update:modelValue', value)
    });
    field.input.dataset.testid = props.testId || '';
    field.input.value = props.modelValue;
    (_a = host.value) === null || _a === void 0 ? void 0 : _a.append(field.container);
    syncError();
}));
watch(() => props.modelValue, (value) => {
    if (field && field.value !== value)
        field.value = value;
});
watch(() => [props.error, props.disabled], syncError);
watch(() => [props.label, props.labelText], syncLabel);
onBeforeUnmount(() => {
    if (field) {
        field.value = '';
        field.container.remove();
    }
    field = undefined;
});</script>

<template lang="pug">
div(ref="host")
</template>
