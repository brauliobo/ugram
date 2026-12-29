import toHHMMSS from '@helpers/string/toHHMMSS';
import {
  DEFAULT_MIN_TRIM_SPAN_RATIO,
  computeTrimmedWaveform,
  normalizeTrimRange,
  trimAudioRange
} from '@helpers/audio/trimAudioBlob';

export const TRIM_MIN_DURATION_MS = 500;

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
    1e-4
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

export function buildTrimMetadata(trimRange, totalDurationSec) {
  const bounds = getTrimBoundsSec(trimRange, totalDurationSec);
  if(!bounds.isTrimmed || bounds.totalDurationSec <= 0) {
    return undefined;
  }
  return {
    trimStart: Number(bounds.startSec.toFixed(3)),
    trimEnd: Number(bounds.endSec.toFixed(3)),
    duration: Number(bounds.durationSec.toFixed(3)),
    totalDuration: Number(bounds.totalDurationSec.toFixed(3)),
    startRatio: bounds.startRatio,
    endRatio: bounds.endRatio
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
  if(!trimmed?.blob) {
    return {
      file: dataBlob,
      objectURLBlob: decodedBlob,
      duration: baseDuration,
      waveform: rawWaveform,
      trimmed: false
    };
  }
  return {
    file: trimmed.blob,
    objectURLBlob: trimmed.wavBlob || trimmed.blob,
    duration: Math.max(1, Math.round(trimmed.duration)),
    waveform: computeTrimmedWaveform(rawWaveform, bounds.startRatio, bounds.endRatio),
    trimmed: true
  };
}

export function applyVideoTrimMetadata(basePayload, trimRange, totalDurationSec) {
  const trimMetadata = buildTrimMetadata(trimRange, totalDurationSec);
  const duration = trimMetadata ?
    Math.max(1, Math.round(trimMetadata.duration)) :
    (totalDurationSec > 0 ? (totalDurationSec | 0) : 0);
  const payload = {
    ...basePayload,
    duration
  };
  if(trimMetadata) {
    payload.trimStart = trimMetadata.trimStart;
    payload.trimEnd = trimMetadata.trimEnd;
    payload.trimRange = trimMetadata;
  }
  return payload;
}
