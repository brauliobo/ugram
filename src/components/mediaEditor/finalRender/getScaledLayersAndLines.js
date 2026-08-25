export default function getScaledLayersAndLines(snapshot, finalTransform, width, height) {
    const {editor: {pixelRatio}, media: {brushDrawnLines, resizableLayers}} = snapshot;
    function processPoint(source) {
        const sine = Math.sin(-finalTransform.rotation);
        const cosine = Math.cos(-finalTransform.rotation);
        const point = [source[0] * cosine + source[1] * sine, source[1] * cosine - source[0] * sine];
        return [
            point[0] * finalTransform.scale + width / 2 + finalTransform.translation[0],
            point[1] * finalTransform.scale + height / 2 + finalTransform.translation[1]
        ];
    }
    const scaledLines = brushDrawnLines.map(({size, points, ...line}) => ({
        ...line,
        points: points.map(processPoint),
        size: size * finalTransform.scale
    }));
    const scaledLayers = resizableLayers.map(source => {
        const layer = structuredClone(source);
        layer.position = processPoint(layer.position);
        layer.rotation += finalTransform.rotation;
        layer.scale *= finalTransform.scale;
        if(layer.textInfo) layer.textInfo.size *= layer.scale * pixelRatio;
        return layer;
    });
    return {scaledLayers, scaledLines};
}
