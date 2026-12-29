import clamp from '@helpers/number/clamp';

export function getOrCreateMediaGain(controller, media) {
  let entry = controller.mediaGainMap.get(media);
  if(entry) {
    return entry;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) {
      return undefined;
    }
    if(!controller.gainAudioContext) {
      controller.gainAudioContext = new AC();
    }
    const ctx = controller.gainAudioContext;
    const source = ctx.createMediaElementSource(media);
    const gain = ctx.createGain();
    // Brick-wall limiter after the gain — keeps amplified peaks below 0 dB so quadratic
    // boosts raise perceived loudness instead of just clipping to the same ceiling.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -1;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0;
    limiter.release.value = 0.05;
    source.connect(gain);
    gain.connect(limiter);
    limiter.connect(ctx.destination);
    entry = {source, gain, limiter};
    controller.mediaGainMap.set(media, entry);
    if(ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return entry;
  } catch(e) {
    return undefined;
  }
}

export function getVolumeForType(controller, mediaType) {
  return mediaType === 'voice' ? clamp(controller._volume + controller._boost, 0, 2) : controller._volume;
}

export function applyVolumeToMedia(controller, media, volume, muted, mediaType) {
  if(mediaType === 'voice') {
    const entry = getOrCreateMediaGain(controller, media);
    if(entry) {
      if(controller.gainAudioContext?.state === 'suspended') {
        controller.gainAudioContext.resume().catch(() => {});
      }
      // Below 100% linear (natural volume control), above 100% quadratic so the slider
      // delivers perceptual loudness, not just a 2× peak multiplier (e.g. 200% → 4× ≈ +12 dB).
      const amp = volume <= 1 ? volume : volume * volume;
      const target = muted ? 0 : amp;
      try {
        entry.gain.gain.setTargetAtTime(target, controller.gainAudioContext.currentTime, 0.01);
      } catch(e) {
        entry.gain.gain.value = target;
      }
      media.volume = 1;
      media.muted = muted;
      return;
    }
  }
  media.volume = Math.min(volume, 1);
  media.muted = muted;
}
