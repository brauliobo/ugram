const dataUrl = document.createElement('canvas').toDataURL('image/webp');
const IS_WEBP_SUPPORTED = typeof dataUrl === 'string' && dataUrl.startsWith('data:image/webp');
export default IS_WEBP_SUPPORTED;
