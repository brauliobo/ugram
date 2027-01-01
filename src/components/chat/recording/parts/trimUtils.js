import canvasToBlob from '@helpers/canvas/canvasToBlob';
import toHHMMSS from '@helpers/string/toHHMMSS';
import {
  DEFAULT_MIN_TRIM_SPAN_RATIO,
  TRIM_EPSILON,
  computeTrimmedWaveform,
  normalizeTrimRange,
  trimAudioRange
} from '@helpers/audio/trimAudioBlob';

const TRIM_MIN_DURATION_MS = 500;

export function formatTrimmedDuration(durationSec) {
  const safeSec = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0;
  return toHHMMSS(Math.max(0, Math.round(safeSec)));
}

export function computeMinTrimSpanRatio(totalMs, minDurationMs = TRIM_MIN_DURATION_MS) {
  if(!Number.isFinite(totalMs) || totalMs <= 0) {
    return DEFAULT_MIN_TRIM_SPAN_RATIO;
  }
  return Math.min(1, Math.max(DEFAULT_MIN_TRIM_SPAN_RATIO, minDurationMs / totalMs));
}

export function getTrimBoundsSec(trimRange, totalDurationSec) {
  const normalized = normalizeTrimRange(
    trimRange?.startRatio ?? 0,
    trimRange?.endRatio ?? 1,
    TRIM_EPSILON
  );
  const total = Number.isFinite(totalDurationSec) && totalDurationSec > 0 ? totalDurationSec : 0;
  const startSec = total * normalized.startRatio;
  const endSec = total * normalized.endRatio;
  const durationSec = Math.max(0, endSec - startSec);
  return {
    startRatio: normalized.startRatio,
    endRatio: normalized.endRatio,
    startSec,
    endSec,
    durationSec,
    totalDurationSec: total,
    isTrimmed: normalized.isTrimmed
  };
}

export async function applyVoiceTrimBeforeSend({
  dataBlob,
  decodedBlob,
  rawWaveform,
  trimRange,
  totalDurationSec
}) {
  const baseDuration = totalDurationSec > 0 ? (totalDurationSec | 0) : 0;
  const bounds = getTrimBoundsSec(trimRange, totalDurationSec);
  if(!bounds.isTrimmed || bounds.totalDurationSec <= 0) {
    return {
      file: dataBlob,
      objectURLBlob: decodedBlob,
      duration: baseDuration,
      waveform: rawWaveform,
      trimmed: false
    };
  }
  const trimmed = await trimAudioRange({
    blob: decodedBlob || dataBlob,
    startSec: bounds.startSec,
    endSec: bounds.endSec,
    totalDuration: bounds.totalDurationSec
  });
  return {
    file: trimmed.blob,
    objectURLBlob: trimmed.wavBlob || trimmed.blob,
    duration: Math.max(1, Math.round(trimmed.duration)),
    waveform: computeTrimmedWaveform(rawWaveform, bounds.startRatio, bounds.endRatio),
    trimmed: true
  };
}

export async function trimVideoRecording(blob, trimRange) {
  const {
    BlobSource, BufferTarget, Conversion, Input, MP4, Mp4OutputFormat, Output, WEBM, getFirstEncodableVideoCodec
  } = await import('mediabunny');
  const input = new Input({source: new BlobSource(blob), formats: [MP4, WEBM]});
  try {
    const bounds = getTrimBoundsSec(trimRange, await input.computeDuration());
    const output = new Output({
      format: new Mp4OutputFormat(),
      target: new BufferTarget()
    });
    let thumb;
    const conversion = await Conversion.init({
      input,
      output,
      video: {
        codec: await getFirstEncodableVideoCodec(['avc', 'vp9']),
        async process(sample) {
          if(!thumb) {
            const canvas = document.createElement('canvas');
            canvas.width = sample.displayWidth;
            canvas.height = sample.displayHeight;
            sample.draw(canvas.getContext('2d'), 0, 0);
            const blob = await canvasToBlob(canvas, 'image/jpeg', 0.9);
            thumb = {blob, size: {width: canvas.width, height: canvas.height}};
          }
          return sample;
        }
      },
      trim: {start: bounds.startSec, end: bounds.endSec}
    });
    if(!conversion.isValid || conversion.discardedTracks.length) {
      await conversion.cancel();
      const reasons = conversion.discardedTracks.map(({track, reason}) => track.type + ': ' + reason);
      throw new Error('Cannot trim recording: ' + reasons.join(', '));
    }
    await conversion.execute();
    return {
      thumb,
      file: new Blob([output.target.buffer], {type: 'video/mp4'}),
      duration: Math.max(1, Math.round(bounds.durationSec))
    };
  } finally {
    input.dispose();
  }
}
