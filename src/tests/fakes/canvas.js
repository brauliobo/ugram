/** A canvas 2D context that accepts every drawing call and reads back blank pixels. */
function context2d(canvas) {
  const gradient = {addColorStop() {}};
  const image = (width, height) => new ImageData(width, height);
  const results = {
    createImageData: (width, height) => width.data ? image(width.width, width.height) : image(width, height),
    getImageData: (x, y, width, height) => image(width, height),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createConicGradient: () => gradient,
    createPattern: () => ({setTransform() {}}),
    measureText: (text) => ({width: String(text).length * 8, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2}),
    getTransform: () => ({a: 1, b: 0, c: 0, d: 1, e: 0, f: 0}),
    getLineDash: () => [],
    isPointInPath: () => false
  };
  const state = {canvas, ...results};
  return new Proxy(state, {get: (target, key) => key in target ? target[key] : () => {}});
}

class ImageData {
  constructor(data, width, height) {
    if(typeof data === 'number') [data, width, height] = [new Uint8ClampedArray(data * width * 4), data, width];
    Object.assign(this, {data, width, height: height ?? data.length / width / 4, colorSpace: 'srgb'});
  }
}

function webglContext(canvas) {
  const results = {
    canvas,
    drawingBufferWidth: canvas.width || 100,
    drawingBufferHeight: canvas.height || 100,
    getContextAttributes: () => ({}),
    getShaderParameter: () => true,
    getProgramParameter: () => true,
    getShaderInfoLog: () => '',
    getProgramInfoLog: () => '',
    getAttribLocation: () => 0,
    getUniformLocation: () => ({}),
    createShader: () => ({}),
    createProgram: () => ({}),
    createBuffer: () => ({}),
    createTexture: () => ({}),
    getExtension: () => null,
    getSupportedExtensions: () => []
  };
  return new Proxy(results, {get: (target, key) => key in target ? target[key] : () => {}});
}

export function installCanvas() {
  globalThis.ImageData = ImageData;
  const contexts = new WeakMap();
  HTMLCanvasElement.prototype.getContext = function(type) {
    if(type === 'webgl' || type === 'webgl2') return webglContext(this);
    if(type !== '2d') return null;
    contexts.has(this) || contexts.set(this, context2d(this));
    return contexts.get(this);
  };
  // As current browsers, it encodes the type asked for, WebP included.
  HTMLCanvasElement.prototype.toDataURL = (type = 'image/png') => `data:${type};base64,`;
  HTMLCanvasElement.prototype.toBlob = function(callback, type = 'image/png') {
    const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    queueMicrotask(() => callback(new Blob([bytes], {type})));
  };
}
