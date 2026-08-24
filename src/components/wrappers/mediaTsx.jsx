var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { Show, createResource, splitProps } from 'solid-js';
import createMiddleware from '@helpers/solid/createMiddleware';
export function MediaTsx(props) {
    const [local, others] = splitProps(props, ['class', 'ref', 'onResult', 'loader', 'itemKey', 'onClick']);
    let ref;
    const ret = (<div class={local.class} ref={(_ref) => {
            var _a;
            ref = _ref;
            (_a = local.ref) === null || _a === void 0 ? void 0 : _a.call(local, ref);
        }} onClick={local.onClick}></div>);
    const [result] = createResource(() => others[local.itemKey], (item) => {
        const middleware = createMiddleware().get();
        return local.loader(Object.assign(Object.assign({}, others), { item,
            middleware, container: ref })).then((result) => __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (!middleware()) {
                return;
            }
            (_a = local.onResult) === null || _a === void 0 ? void 0 : _a.call(local, result);
            return result;
        }));
    });
    return (<Show when={result.latest}>
      {ret}
    </Show>);
}
