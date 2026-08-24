var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createResource } from 'solid-js';
import PeerTitle from '@components/peerTitle';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import { attachClassName } from '@helpers/solid/classname';
import createListenerSetter from '../helpers/solid/createListenerSetter';
export const PeerTitleTsx = (props) => {
    var _a;
    const peerTitle = new PeerTitle();
    const listenerSetter = createListenerSetter();
    props.ref instanceof Function && ((_a = props.ref) === null || _a === void 0 ? void 0 : _a.call(props, peerTitle.element)); // solid will always make it a function
    const [loaded] = createResource(() => [props.peerId, props.threadId], (_a) => __awaiter(void 0, [_a], void 0, function* ([peerId, threadId]) {
        yield peerTitle.update({
            peerId,
            threadId,
            dialog: false,
            onlyFirstName: props.onlyFirstName,
            username: props.username,
            limitSymbols: props.limitSymbols,
            withIcons: props.withIcons
        });
        if (props.onClick) {
            attachClickEvent(peerTitle.element, props.onClick, { listenerSetter });
        }
        return true;
    }));
    attachClassName(peerTitle.element, () => props.class);
    return (<>
      {loaded() && peerTitle.element}
    </>);
};
