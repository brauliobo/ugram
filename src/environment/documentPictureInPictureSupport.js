/*
 * https://github.com/morethanwords/tweb
 * Copyright (C) 2019-2021 Eduard Kuzmenko
 * https://github.com/morethanwords/tweb/blob/master/LICENSE
 */
var _a;
// Document Picture-in-Picture lets an arbitrary DOM subtree (not just a <video>) live in an
// always-on-top OS window — https://developer.chrome.com/docs/web-platform/document-picture-in-picture.
// Chromium-only as of 2026; absent everywhere else, so the chat-PiP entry point is gated on this.
const DOCUMENT_PICTURE_IN_PICTURE_SUPPORTED = typeof window !== 'undefined' &&
    'documentPictureInPicture' in window &&
    typeof ((_a = window.documentPictureInPicture) === null || _a === void 0 ? void 0 : _a.requestWindow) === 'function';
export default DOCUMENT_PICTURE_IN_PICTURE_SUPPORTED;
