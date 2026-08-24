var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
import { createPopup } from '@components/popups/indexTsx';
import CreateBotPopup from '@components/popups/createBot/CreateBotPopup';
export default function showCreateBotPopup(props) {
    const { HotReloadGuard } = props, rest = __rest(props, ["HotReloadGuard"]);
    createPopup(() => (<HotReloadGuard>
      <CreateBotPopup {...rest}/>
    </HotReloadGuard>));
}
