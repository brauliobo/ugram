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
import { unwrap } from 'solid-js/store';
export default function getScaledLayersAndLines(context, finalTransform, width, height) {
    const { mediaState: { resizableLayers, brushDrawnLines }, editorState: { pixelRatio } } = context;
    function processPoint(point) {
        const r = [Math.sin(-finalTransform.rotation), Math.cos(-finalTransform.rotation)];
        point = [point[0] * r[1] + point[1] * r[0], point[1] * r[1] - point[0] * r[0]];
        point = [
            point[0] * finalTransform.scale + width / 2 + finalTransform.translation[0],
            point[1] * finalTransform.scale + height / 2 + finalTransform.translation[1]
        ];
        return point;
    }
    const scaledLines = brushDrawnLines.map((_a) => {
        var { size, points } = _a, line = __rest(_a, ["size", "points"]);
        return (Object.assign(Object.assign({}, line), { size: size * finalTransform.scale, points: points.map(processPoint) }));
    });
    const scaledLayers = resizableLayers.map((layerStore) => {
        const layer = Object.assign({}, unwrap(layerStore));
        layer.position = processPoint(layer.position);
        layer.rotation += finalTransform.rotation;
        layer.scale *= finalTransform.scale;
        if (layer.textInfo) {
            layer.textInfo = Object.assign({}, layer.textInfo);
            layer.textInfo.size *= layer.scale * pixelRatio;
        }
        return layer;
    });
    return { scaledLines, scaledLayers };
}
