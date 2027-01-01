/**
 * Camera, microphone and WebRTC. The app decides at load time whether it can call, so live
 * scenarios import this before anything else.
 */
import {installMedia} from '../../fakes/media';
import {installWebRTC} from '../../fakes/webrtc';

// A browser's message ports create typed arrays of the receiving realm; Node's create
// Node's, so those must be the page's, as `Blob` is.
const bytes = Buffer.alloc(1);
vi.stubGlobal('Uint8Array', Object.getPrototypeOf(Buffer.prototype).constructor);
vi.stubGlobal('ArrayBuffer', Object.getPrototypeOf(bytes.buffer).constructor);

installMedia();
installWebRTC();
