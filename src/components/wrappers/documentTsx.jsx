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
import wrapDocument from '@components/wrappers/document';
import { MediaTsx } from '@components/wrappers/mediaTsx';
const loader = (options) => {
    const { container } = options, rest = __rest(options, ["container"]);
    return wrapDocument(rest).then((element) => {
        container.appendChild(element);
        return element;
    });
};
export default function DocumentTsx(props) {
    return (<MediaTsx {...props} itemKey="message" loader={loader}/>);
}
