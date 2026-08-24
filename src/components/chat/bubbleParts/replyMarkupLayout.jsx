import { children, createContext, createEffect, createMemo, createSignal, For, Show, useContext } from 'solid-js';
import { render } from 'solid-js/web';
import wrapKeyboardButton from '@components/wrappers/keyboardButton';
import classNames from '@helpers/string/classNames';
import { IconTsx } from '@components/iconTsx';
import RippleElement from '@components/rippleElement';
import filterReplyMarkupRows from '@components/chat/bubbleParts/filterReplyMarkupRows';
const Context = createContext();
const ReplyMarkupLayout = (props) => {
    const [elements, setElements] = createSignal([]);
    const value = {
        elements
    };
    const resolvedChildren = children(() => (<Context.Provider value={value}>
      {props.children}
    </Context.Provider>));
    createEffect(() => void setElements(resolvedChildren.toArray()));
    return (<div class="reply-markup">
      {resolvedChildren()}
    </div>);
};
const RowContext = createContext();
ReplyMarkupLayout.Row = (props) => {
    const context = useContext(Context);
    const [elements, setElements] = createSignal([]);
    let ref;
    const value = {
        get isLast() {
            return context.elements()[context.elements().length - 1] === ref;
        },
        elements
    };
    const resolvedChildren = children(() => (<RowContext.Provider value={value}>
      {props.children}
    </RowContext.Provider>));
    createEffect(() => void setElements(resolvedChildren.toArray()));
    return (<div ref={ref} class={classNames('reply-markup-row', props.class)}>
      {resolvedChildren()}
    </div>);
};
ReplyMarkupLayout.Button = (props) => {
    const rowContext = useContext(RowContext);
    let ref;
    const isFirst = createMemo(() => rowContext.elements()[0] === ref);
    const isLast = createMemo(() => rowContext.elements()[rowContext.elements().length - 1] === ref);
    return (<RippleElement component={props.as || 'button'} ref={(_ref) => {
            var _a;
            ref = _ref;
            (_a = props.ref) === null || _a === void 0 ? void 0 : _a.call(props, ref);
        }} class={classNames('reply-markup-button', rowContext.isLast && isFirst() && 'is-first', rowContext.isLast && isLast() && 'is-last', props.class)} onClick={props.onClick}>
      <Show when={props.icon}>
        <IconTsx icon={props.icon} class="reply-markup-button-icon"/>
      </Show>
      <span class={classNames('reply-markup-button-text', props.textClass)}>
        {props.children}
      </span>
    </RippleElement>);
};
ReplyMarkupLayout.Inline = (props) => {
    const rows = filterReplyMarkupRows(props.rows);
    return (<ReplyMarkupLayout>
      <For each={rows}>
        {(row) => (<ReplyMarkupLayout.Row>
            <For each={row.buttons}>
              {(button) => {
                return wrapKeyboardButton({
                    button,
                    chat: props.chat,
                    message: props.message,
                    wrapOptions: props.wrapOptions
                });
            }}
            </For>
          </ReplyMarkupLayout.Row>)}
      </For>
    </ReplyMarkupLayout>);
};
export default ReplyMarkupLayout;
export function createInlineReplyMarkup(options) {
    const container = document.createElement('div');
    const dispose = render(() => (<ReplyMarkupLayout.Inline rows={options.rows} chat={options.chat} message={options.message} wrapOptions={options.wrapOptions}/>), container);
    options.wrapOptions.middleware.onDestroy(dispose);
    return container.firstElementChild || container;
}
