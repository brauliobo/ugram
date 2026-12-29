import clamp from '@helpers/number/clamp';
import OggOpusWriter from '@helpers/voiceRecorder/oggOpusWriter';
import {
  WAVEFORM_BYTES_LENGTH,
  WAVEFORM_SAMPLES_COUNT
} from '@helpers/voiceWaveformAnalyser';

export const DEFAULT_MIN_TRIM_SPAN_RATIO = 0.05;
export const TRIM_EPSILON = 1e-4;

const OPUS_VALID_SAMPLE_RATES = new Set([8000, 12000, 16000, 24000, 48000]);
const OPUS_TARGET_SAMPLE_RATE = 48000;
const OPUS_DEFAULT_BITRATE = 32000;
const OPUS_FRAME_DURATION_US = 20000;
const OPUS_DEFAULT_FRAME_SAMPLES = (OPUS_FRAME_DURATION_US * OPUS_TARGET_SAMPLE_RATE) / 1000000;

export function isTrimRangeActive(startRatio, endRatio) {
  return startRatio > TRIM_EPSILON || endRatio < 1 - TRIM_EPSILON;
}

export function normalizeTrimRange(
  startRatio = 0,
  endRatio = 1,
  minSpanRatio = DEFAULT_MIN_TRIM_SPAN_RATIO
) {
  const safeMinSpan = clamp(
    Number.isFinite(minSpanRatio) ? minSpanRatio : DEFAULT_MIN_TRIM_SPAN_RATIO,
    TRIM_EPSILON,
    1
  );

  let start = clamp(Number.isFinite(startRatio) ? startRatio : 0, 0, 1);
  let end = clamp(Number.isFinite(endRatio) ? endRatio : 1, 0, 1);

  if(start > end) {
    const tmp = start;
    start = end;
    end = tmp;
  }

  if(safeMinSpan >= 1) {
    return {startRatio: 0, endRatio: 1, isTrimmed: false};
  }

  if(end - start < safeMinSpan) {
    end = Math.min(1, start + safeMinSpan);
    if(end - start < safeMinSpan) {
      start = Math.max(0, end - safeMinSpan);
    }
  }

  return {
    startRatio: start,
    endRatio: end,
    isTrimmed: isTrimRangeActive(start, end)
  };
}

export function unpackWaveform5Bit(bytes, sampleCount = WAVEFORM_SAMPLES_COUNT) {
  const samples = new Uint8Array(sampleCount);
  if(!bytes || !bytes.length) {
    return samples;
  }
  for(let i = 0; i < sampleCount; ++i) {
    const bitOffset = i * 5;
    const byteIndex = bitOffset >> 3;
    if(byteIndex >= bytes.length) {
      break;
    }
    const bitShift = bitOffset & 7;
    let value = (bytes[byteIndex] >> bitShift) & 0x1F;
    if(bitShift > 3 && byteIndex + 1 < bytes.length) {
      value |= (bytes[byteIndex + 1] << (8 - bitShift)) & 0x1F;
    }
    samples[i] = value;
  }
  return samples;
}

export function packWaveform5Bit(samples) {
  const count = Math.min(samples.length, WAVEFORM_SAMPLES_COUNT);
  const result = new Uint8Array(WAVEFORM_BYTES_LENGTH);
  for(let i = 0; i < count; ++i) {
    const v = clamp(Math.round(samples[i] || 0), 0, 31);
    const bitOffset = i * 5;
    const byteIndex = bitOffset >> 3;
    const bitShift = bitOffset & 7;
    result[byteIndex] |= (v << bitShift) & 0xFF;
    if(bitShift > 3 && byteIndex + 1 < result.length) {
      result[byteIndex + 1] |= (v >> (8 - bitShift)) & 0xFF;
    }
  }
  return result;
}

function resamplePeaks(slice, targetCount) {
  const out = new Array(targetCount);
  if(!slice.length) {
    out.fill(0);
    return out;
  }
  if(slice.length === targetCount) {
    for(let i = 0; i < targetCount; ++i) {
      out[i] = slice[i];
    }
    return out;
  }
  if(slice.length < targetCount) {
    const denom = Math.max(1, targetCount - 1);
    const maxIdx = slice.length - 1;
    for(let i = 0; i < targetCount; ++i) {
      const pos = (i / denom) * maxIdx;
      const lo = Math.floor(pos);
      const hi = Math.min(maxIdx, Math.ceil(pos));
      const t = pos - lo;
      out[i] = slice[lo] * (1 - t) + slice[hi] * t;
    }
    return out;
  }
  const ratio = slice.length / targetCount;
  for(let i = 0; i < targetCount; ++i) {
    const start = Math.floor(i * ratio);
    const end = Math.max(start + 1, Math.floor((i + 1) * ratio));
    let peak = 0;
    for(let j = start; j < end && j < slice.length; ++j) {
      if(slice[j] > peak) {
        peak = slice[j];
      }
    }
    out[i] = peak;
  }
  return out;
}

export function computeTrimmedWaveform(waveform, startRatio = 0, endRatio = 1) {
  if(!waveform) {
    return waveform;
  }

  const range = normalizeTrimRange(startRatio, endRatio, 0.01);

  if(waveform instanceof Uint8Array) {
    if(!waveform.length) {
      return new Uint8Array(0);
    }
    if(!range.isTrimmed) {
      return new Uint8Array(waveform);
    }
    const unpacked = unpackWaveform5Bit(waveform, WAVEFORM_SAMPLES_COUNT);
    const startIdx = Math.floor(range.startRatio * unpacked.length);
    const endIdx = Math.max(startIdx + 1, Math.ceil(range.endRatio * unpacked.length));
    const sliced = unpacked.subarray(startIdx, Math.min(unpacked.length, endIdx));
    const resampled = resamplePeaks(sliced, WAVEFORM_SAMPLES_COUNT);
    return packWaveform5Bit(resampled);
  }

  if(Array.isArray(waveform) || ArrayBuffer.isView(waveform)) {
    const len = waveform.length;
    if(!len) {
      return Array.isArray(waveform) ? [] : new waveform.constructor(0);
    }
    if(!range.isTrimmed) {
      return Array.isArray(waveform) ? waveform.slice() : new waveform.constructor(waveform);
    }
    const startIdx = Math.floor(range.startRatio * len);
    const endIdx = Math.max(startIdx + 1, Math.ceil(range.endRatio * len));
    const sliced = [];
    for(let i = startIdx; i < Math.min(len, endIdx); ++i) {
      sliced.push(waveform[i]);
    }
    const resampled = resamplePeaks(sliced, len);
    return Array.isArray(waveform) ? resampled : new waveform.constructor(resampled);
  }

  return waveform;
}

function writeAscii(view, offset, text) {
  for(let i = 0; i < text.length; ++i) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

export function encodePcmToWavBlob(channels, sampleRate) {
  const numChannels = Math.max(1, channels.length);
  const frameCount = channels[0]?.length || 0;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = frameCount * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for(let i = 0; i < frameCount; ++i) {
    for(let ch = 0; ch < numChannels; ++ch) {
      const sample = clamp(channels[ch][i] || 0, -1, 1);
      const int16 = sample < 0 ? Math.round(sample * 0x8000) : Math.round(sample * 0x7FFF);
      view.setInt16(offset, int16, true);
      offset += 2;
    }
  }

  return new Blob([buffer], {type: 'audio/wav'});
}

function readAscii(view, offset, length) {
  let out = '';
  for(let i = 0; i < length; ++i) {
    out += String.fromCharCode(view.getUint8(offset + i));
  }
  return out;
}

export function decodeWavArrayBuffer(arrayBuffer) {
  if(!arrayBuffer || arrayBuffer.byteLength < 44) {
    return undefined;
  }
  const view = new DataView(arrayBuffer);
  if(readAscii(view, 0, 4) !== 'RIFF' || readAscii(view, 8, 4) !== 'WAVE') {
    return undefined;
  }

  let offset = 12;
  let audioFormat = 1;
  let numChannels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let dataOffset = -1;
  let dataLength = 0;

  while(offset + 8 <= arrayBuffer.byteLength) {
    const chunkId = readAscii(view, offset, 4);
    const chunkSize = view.getUint32(offset + 4, true);
    const chunkStart = offset + 8;

    if(chunkId === 'fmt ' && chunkSize >= 16 && chunkStart + 16 <= arrayBuffer.byteLength) {
      audioFormat = view.getUint16(chunkStart, true);
      numChannels = view.getUint16(chunkStart + 2, true);
      sampleRate = view.getUint32(chunkStart + 4, true);
      bitsPerSample = view.getUint16(chunkStart + 14, true);
    } else if(chunkId === 'data') {
      dataOffset = chunkStart;
      dataLength = Math.min(chunkSize, arrayBuffer.byteLength - chunkStart);
      break;
    }

    offset = chunkStart + chunkSize + (chunkSize & 1);
  }

  if(dataOffset < 0 || !numChannels || !sampleRate || (audioFormat !== 1 && audioFormat !== 3)) {
    return undefined;
  }

  const bytesPerSample = bitsPerSample >> 3;
  if(!bytesPerSample || (bytesPerSample !== 2 && bytesPerSample !== 4)) {
    return undefined;
  }

  const frameCount = Math.floor(dataLength / (numChannels * bytesPerSample));
  const channels = [];
  for(let ch = 0; ch < numChannels; ++ch) {
    channels.push(new Float32Array(frameCount));
  }

  let cursor = dataOffset;
  for(let i = 0; i < frameCount; ++i) {
    for(let ch = 0; ch < numChannels; ++ch) {
      if(audioFormat === 3 && bytesPerSample === 4) {
        channels[ch][i] = view.getFloat32(cursor, true);
      } else if(bytesPerSample === 2) {
        channels[ch][i] = view.getInt16(cursor, true) / 0x8000;
      } else {
        channels[ch][i] = view.getInt32(cursor, true) / 0x80000000;
      }
      cursor += bytesPerSample;
    }
  }

  return {
    channels,
    sampleRate,
    length: frameCount,
    duration: frameCount / sampleRate
  };
}

async function readBlobAsArrayBuffer(blob) {
  if(typeof blob.arrayBuffer === 'function') {
    return await blob.arrayBuffer();
  }
  if(typeof FileReader !== 'undefined') {
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error || new Error('Failed to read audio blob'));
      reader.readAsArrayBuffer(blob);
    });
  }
  return await new Response(blob).arrayBuffer();
}

async function decodeAudioBuffer(arrayBuffer) {
  const AudioCtx = typeof AudioContext !== 'undefined' ?
    AudioContext :
    (typeof webkitAudioContext !== 'undefined' ? webkitAudioContext : undefined);

  if(AudioCtx) {
    let ctx;
    try {
      ctx = new AudioCtx();
      const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
      const channels = [];
      for(let ch = 0; ch < decoded.numberOfChannels; ++ch) {
        channels.push(new Float32Array(decoded.getChannelData(ch)));
      }
      return {
        channels,
        sampleRate: decoded.sampleRate,
        length: decoded.length,
        duration: decoded.duration
      };
    } catch(err) {
      void err;
    } finally {
      if(ctx && typeof ctx.close === 'function' && ctx.state !== 'closed') {
        try {
          await ctx.close();
        } catch(err) {
          void err;
        }
      }
    }
  }

  const OfflineCtx = typeof OfflineAudioContext !== 'undefined' ?
    OfflineAudioContext :
    (typeof webkitOfflineAudioContext !== 'undefined' ? webkitOfflineAudioContext : undefined);

  if(OfflineCtx) {
    try {
      const offline = new OfflineCtx(1, 1, OPUS_TARGET_SAMPLE_RATE);
      const decoded = await offline.decodeAudioData(arrayBuffer.slice(0));
      const channels = [];
      for(let ch = 0; ch < decoded.numberOfChannels; ++ch) {
        channels.push(new Float32Array(decoded.getChannelData(ch)));
      }
      return {
        channels,
        sampleRate: decoded.sampleRate,
        length: decoded.length,
        duration: decoded.duration
      };
    } catch(err) {
      void err;
    }
  }

  return decodeWavArrayBuffer(arrayBuffer);
}

async function resampleChannelsIfNeeded(channels, sourceRate, targetRate) {
  if(sourceRate === targetRate) {
    return {channels, sampleRate: sourceRate};
  }
  const OfflineCtx = typeof OfflineAudioContext !== 'undefined' ?
    OfflineAudioContext :
    (typeof webkitOfflineAudioContext !== 'undefined' ? webkitOfflineAudioContext : undefined);

  const srcLen = channels[0]?.length || 0;
  const targetLen = Math.max(1, Math.round((srcLen * targetRate) / sourceRate));

  if(OfflineCtx && typeof OfflineCtx.prototype?.createBuffer === 'function') {
    try {
      const offline = new OfflineCtx(channels.length, targetLen, targetRate);
      const srcBuf = offline.createBuffer(channels.length, srcLen, sourceRate);
      for(let ch = 0; ch < channels.length; ++ch) {
        srcBuf.copyToChannel(channels[ch], ch);
      }
      const source = offline.createBufferSource();
      source.buffer = srcBuf;
      source.connect(offline.destination);
      source.start(0);
      const rendered = await offline.startRendering();
      const out = [];
      for(let ch = 0; ch < rendered.numberOfChannels; ++ch) {
        out.push(new Float32Array(rendered.getChannelData(ch)));
      }
      return {channels: out, sampleRate: targetRate};
    } catch(err) {
      void err;
    }
  }

  return {channels, sampleRate: sourceRate};
}

async function encodePcmToOggOpusBlob(channels, sampleRate) {
  if(typeof AudioEncoder !== 'function' || typeof AudioData !== 'function') {
    return undefined;
  }

  const numberOfChannels = Math.min(2, Math.max(1, channels.length));
  const targetRate = OPUS_VALID_SAMPLE_RATES.has(sampleRate) ? sampleRate : OPUS_TARGET_SAMPLE_RATE;
  const resampled = await resampleChannelsIfNeeded(channels.slice(0, numberOfChannels), sampleRate, targetRate);
  if(!OPUS_VALID_SAMPLE_RATES.has(resampled.sampleRate)) {
    return undefined;
  }

  const config = {
    codec: 'opus',
    sampleRate: resampled.sampleRate,
    numberOfChannels,
    bitrate: OPUS_DEFAULT_BITRATE
  };

  if(typeof AudioEncoder.isConfigSupported === 'function') {
    try {
      const support = await AudioEncoder.isConfigSupported(config);
      if(!support?.supported) {
        return undefined;
      }
    } catch(err) {
      void err;
      return undefined;
    }
  }

  const writer = new OggOpusWriter({
    channels: numberOfChannels,
    inputSampleRate: resampled.sampleRate
  });
  let opusHeadCaptured = false;
  let encodeError;

  const encoder = new AudioEncoder({
    output: (chunk, metadata) => {
      const desc = metadata?.decoderConfig?.description;
      if(!opusHeadCaptured && desc) {
        const bytes = desc instanceof ArrayBuffer ?
          new Uint8Array(desc) :
          new Uint8Array(desc.buffer, desc.byteOffset, desc.byteLength);
        writer.setOpusHead(bytes);
        opusHeadCaptured = true;
      }
      const packet = new Uint8Array(chunk.byteLength);
      chunk.copyTo(packet);
      const durationUs = chunk.duration ?? OPUS_FRAME_DURATION_US;
      const durationSamples = Math.round((durationUs * OPUS_TARGET_SAMPLE_RATE) / 1000000) || OPUS_DEFAULT_FRAME_SAMPLES;
      writer.writePacket(packet, durationSamples);
    },
    error: (err) => {
      encodeError = err;
    }
  });

  try {
    encoder.configure(config);
    const totalFrames = resampled.channels[0].length;
    const chunkFrames = Math.max(1, Math.round(resampled.sampleRate * 0.02));
    let frameOffset = 0;

    while(frameOffset < totalFrames) {
      const frames = Math.min(chunkFrames, totalFrames - frameOffset);
      const planar = new Float32Array(frames * numberOfChannels);
      for(let ch = 0; ch < numberOfChannels; ++ch) {
        planar.set(resampled.channels[ch].subarray(frameOffset, frameOffset + frames), ch * frames);
      }
      const timestamp = Math.round((frameOffset * 1000000) / resampled.sampleRate);
      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate: resampled.sampleRate,
        numberOfFrames: frames,
        numberOfChannels,
        timestamp,
        data: planar
      });
      encoder.encode(audioData);
      audioData.close();
      frameOffset += frames;
    }

    await encoder.flush();
    if(encodeError) {
      return undefined;
    }
    const oggBytes = writer.finalize();
    if(!oggBytes.length) {
      return undefined;
    }
    return new Blob([oggBytes], {type: 'audio/ogg'});
  } catch(err) {
    void err;
    return undefined;
  } finally {
    if(encoder.state !== 'closed') {
      try {
        encoder.close();
      } catch(err) {
        void err;
      }
    }
  }
}

export async function trimAudioRange({blob, startSec = 0, endSec, totalDuration} = {}) {
  if(!blob) {
    throw new Error('trimAudioRange requires an audio blob');
  }

  const knownTotal = Number.isFinite(totalDuration) && totalDuration > 0 ? totalDuration : undefined;
  if(knownTotal !== undefined) {
    const reqStart = clamp(Number.isFinite(startSec) ? startSec : 0, 0, knownTotal);
    const reqEnd = clamp(Number.isFinite(endSec) ? endSec : knownTotal, 0, knownTotal);
    if(reqStart <= 0.01 && reqEnd >= knownTotal - 0.01) {
      return {
        blob,
        wavBlob: blob.type === 'audio/wav' ? blob : undefined,
        startSec: 0,
        endSec: knownTotal,
        duration: knownTotal,
        trimmed: false,
        mimeType: blob.type || 'audio/ogg'
      };
    }
  }

  const arrayBuffer = await readBlobAsArrayBuffer(blob);
  const decoded = await decodeAudioBuffer(arrayBuffer);
  if(!decoded || !decoded.length || !decoded.sampleRate) {
    throw new Error('Unable to decode audio blob for trimming');
  }

  const resolvedDuration = decoded.duration > 0 ? decoded.duration : (knownTotal || 0);
  const safeStart = clamp(Number.isFinite(startSec) ? startSec : 0, 0, resolvedDuration);
  const safeEnd = clamp(Number.isFinite(endSec) ? endSec : resolvedDuration, 0, resolvedDuration);
  const start = Math.min(safeStart, safeEnd);
  const end = Math.max(safeStart, safeEnd);

  if(start <= 0.01 && end >= resolvedDuration - 0.01) {
    return {
      blob,
      wavBlob: blob.type === 'audio/wav' ? blob : undefined,
      startSec: 0,
      endSec: resolvedDuration,
      duration: resolvedDuration,
      trimmed: false,
      mimeType: blob.type || 'audio/ogg',
      sampleRate: decoded.sampleRate,
      numberOfChannels: decoded.channels.length
    };
  }

  const startFrame = clamp(Math.floor(start * decoded.sampleRate), 0, Math.max(0, decoded.length - 1));
  const endFrame = clamp(Math.ceil(end * decoded.sampleRate), startFrame + 1, decoded.length);
  const slicedChannels = decoded.channels.map((ch) => ch.slice(startFrame, endFrame));
  const trimmedDuration = (endFrame - startFrame) / decoded.sampleRate;

  const wavBlob = encodePcmToWavBlob(slicedChannels, decoded.sampleRate);
  const opusBlob = await encodePcmToOggOpusBlob(slicedChannels, decoded.sampleRate);
  const outputBlob = opusBlob || wavBlob;

  return {
    blob: outputBlob,
    wavBlob,
    startSec: startFrame / decoded.sampleRate,
    endSec: endFrame / decoded.sampleRate,
    duration: trimmedDuration,
    trimmed: true,
    mimeType: outputBlob.type,
    sampleRate: decoded.sampleRate,
    numberOfChannels: slicedChannels.length
  };
}
