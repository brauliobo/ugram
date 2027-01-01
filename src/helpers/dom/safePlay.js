import {canPlayVideoNow, deferVideoPlayback} from '@helpers/idleSuspension';

const pending = new WeakMap();

export function pauseMedia(media) {
  if(media.paused) return;
  media.pause();
  const playback = pending.get(media);
  if(playback) {
    playback.paused = true;
    pending.delete(media);
  }
}

export default async function safePlay(media, {explicit = false} = {}) {
  if(!explicit && media instanceof HTMLVideoElement && !canPlayVideoNow(media)) {
    deferVideoPlayback(media);
    return;
  }

  const playback = (!media.paused && pending.get(media)) || {paused: false, count: 0};
  pending.set(media, playback);
  playback.count++;
  try {
    await media.play();
  } catch(error) {
    if(error.name !== 'AbortError' || !playback.paused) throw error;
  } finally {
    playback.count--;
    if(!playback.count && pending.get(media) === playback) pending.delete(media);
  }
}
