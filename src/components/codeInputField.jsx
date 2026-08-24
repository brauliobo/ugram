import styles from '@components/codeInputField.module.scss';
import classNames from '@helpers/string/classNames';
import { children, createRoot, createSignal, Index, Show } from 'solid-js';
import { subscribeOn } from '@helpers/solid/subscribeOn';
import { Transition } from '@vendor/solid-transition-group';
export default class CodeInputFieldCompat {
    constructor(options) {
        this.options = options;
        this.errorSignal = createSignal(false);
        this.disabledSignal = createSignal(false);
        this.valueSignal = createSignal('');
        this.container = createRoot((dispose) => {
            this.dispose = dispose;
            const el = (<CodeInputField {...options} ref={this.input} error={this.errorSignal[0]()} disabled={this.disabledSignal[0]()} valueSignal={this.valueSignal}/>);
            return children(() => el)();
        });
    }
    set error(value) {
        this.errorSignal[1](value);
    }
    set disabled(value) {
        this.disabledSignal[1](value);
    }
    set value(value) {
        this.valueSignal[1](value);
    }
    get value() {
        return this.valueSignal[0]();
    }
    cleanup() {
        this.dispose();
    }
}
export function CodeInputField(props) {
    var _a;
    const [value, setValue] = (_a = props.valueSignal) !== null && _a !== void 0 ? _a : createSignal('');
    const [activeIndexStart, setActiveIndexStart] = createSignal(-1);
    const [activeIndexEnd, setActiveIndexEnd] = createSignal(-1);
    const [isInserting, setIsInserting] = createSignal(false);
    let isFocused = false;
    let isShiftKeyDown = false;
    const previousSelection = {
        inserting: false,
        start: null,
        end: null
    };
    const syncSelection = (props) => {
        previousSelection.inserting = props.inserting;
        previousSelection.start = props.originalStart;
        previousSelection.end = props.originalEnd;
        const start = props.start;
        const end = props.end;
        if (start === null || end === null) {
            setActiveIndexStart(-1);
            setActiveIndexEnd(-1);
            return;
        }
        setActiveIndexStart(start);
        setActiveIndexEnd(end);
    };
    const onSelectionChange = (inputType) => {
        if (!isFocused ||
            inputRef.ownerDocument.activeElement !== inputRef ||
            inputRef.selectionStart === null ||
            inputRef.selectionEnd === null) {
            syncSelection({
                start: null,
                end: null,
                inserting: false,
                originalStart: inputRef.selectionStart,
                originalEnd: inputRef.selectionEnd
            });
            setIsInserting(false);
            return;
        }
        const maxLength = props.length;
        const inserting = inputRef.value.length < maxLength &&
            inputRef.selectionStart === inputRef.value.length;
        setIsInserting(inserting);
        if (inserting || inputRef.selectionStart !== inputRef.selectionEnd) {
            syncSelection({
                start: inputRef.selectionStart,
                end: inserting ? inputRef.selectionEnd + 1 : inputRef.selectionEnd,
                inserting: inserting,
                originalStart: inputRef.selectionStart,
                originalEnd: inputRef.selectionEnd
            });
            return;
        }
        let selectionStart = 0;
        let selectionEnd = 0;
        let direction = undefined;
        if (inputRef.selectionStart === 0) {
            selectionStart = 0;
            selectionEnd = 1;
            direction = 'forward';
        }
        else if (inputRef.selectionStart === maxLength) {
            selectionStart = maxLength - 1;
            selectionEnd = maxLength;
            direction = 'backward';
        }
        else {
            let startOffset = 0;
            let endOffset = 1;
            if (previousSelection.start !== null && previousSelection.end !== null) {
                const navigatedBackwards = inputRef.selectionStart < previousSelection.end &&
                    Math.abs(previousSelection.start - previousSelection.end) === 1;
                direction = navigatedBackwards ? 'backward' : 'forward';
                if ((navigatedBackwards &&
                    !previousSelection.inserting &&
                    inputType !== 'deleteContentForward') ||
                    (!navigatedBackwards && isShiftKeyDown)) {
                    startOffset += -1;
                }
            }
            if (isShiftKeyDown && inputType === undefined) {
                endOffset += 1;
            }
            selectionStart = inputRef.selectionStart + startOffset;
            selectionEnd = inputRef.selectionEnd + startOffset + endOffset;
        }
        inputRef.setSelectionRange(selectionStart, selectionEnd, direction);
        syncSelection({
            start: selectionStart,
            end: selectionEnd,
            inserting: inserting,
            originalStart: inputRef.selectionStart,
            originalEnd: inputRef.selectionEnd
        });
    };
    subscribeOn(document)('selectionchange', () => onSelectionChange());
    let inputRef;
    return (<div class={classNames(styles.wrap, props.error && styles.error, props.disabled && styles.disabled, props.class)}>
      <input ref={(el) => {
            var _a;
            inputRef = el;
            (_a = props.ref) === null || _a === void 0 ? void 0 : _a.call(props, el);
        }} class={styles.input} inputmode="numeric" autocomplete="one-time-code" required spellcheck={false} pattern="^\d*$" value={value()} disabled={props.disabled} onFocus={() => {
            inputRef.setSelectionRange(value().length, value().length);
            isFocused = true;
            onSelectionChange();
        }} onBlur={() => {
            isFocused = false;
            onSelectionChange();
        }} onKeyDown={(e) => {
            if (e.key === 'Shift') {
                isShiftKeyDown = true;
            }
        }} onKeyUp={(e) => {
            if (e.key === 'Shift') {
                isShiftKeyDown = false;
            }
        }} onInput={(e) => {
            var _a, _b, _c, _d, _e, _f;
            const rawValue = inputRef.value;
            let finalValue = rawValue;
            const oldValue = value();
            const selectionSize = Math.abs(((_a = previousSelection.start) !== null && _a !== void 0 ? _a : 0) - ((_b = previousSelection.end) !== null && _b !== void 0 ? _b : 0));
            if ((previousSelection.inserting || selectionSize === oldValue.length)) {
                finalValue = finalValue.replace(/[^\d]/g, '');
            }
            finalValue = finalValue.slice(0, props.length);
            const hasInvalidChars = !/^\d*$/.test(finalValue);
            if ((rawValue.length !== 0 && finalValue.length === 0) ||
                finalValue === oldValue ||
                hasInvalidChars) {
                e.preventDefault();
                e.currentTarget.value = oldValue;
                if (hasInvalidChars) {
                    e.currentTarget.setSelectionRange((_c = previousSelection.start) !== null && _c !== void 0 ? _c : 0, (_d = previousSelection.end) !== null && _d !== void 0 ? _d : 0);
                }
                return;
            }
            if (finalValue.length < oldValue.length) {
                onSelectionChange(e.inputType);
            }
            setValue(finalValue);
            (_e = props.onChange) === null || _e === void 0 ? void 0 : _e.call(props, finalValue);
            if (finalValue.length === props.length) {
                (_f = props.onFill) === null || _f === void 0 ? void 0 : _f.call(props, finalValue);
            }
        }}/>

      <Index each={Array.from({ length: props.length })}>
        {(_, idx) => (<div class={classNames(styles.digit, (activeIndexStart() <= idx && idx < activeIndexEnd()) && styles.active)}>
            <Transition>
              <Show when={value()[idx]}>
                <div class={styles.digitContent}>
                  {value()[idx]}
                </div>
              </Show>
            </Transition>
            {isInserting() && value().length === idx && <div class={styles.caret}/>}
          </div>)}
      </Index>
    </div>);
}
