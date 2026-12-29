import {APP_TITLE, sanitizeAppTitle} from '@config/app';
import {getPlatformHost} from '@/ugram/platform';

const PIP_TITLE_MAX_LENGTH = 120;

export const PIP_ICONS = {
  returnToTab: 'M19 5H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 12H5V7h14v10zm-8-7l-4 3 4 3v-2h5v-2h-5v-2z',
  close: 'M18.3 5.71L12 12l6.3 6.29-1.41 1.42L10.59 13.4 4.29 19.71 2.88 18.29 9.17 12 2.88 5.71 4.29 4.29 10.59 10.6 16.89 4.29z'
};

function extractFirstNonEmptyLine(text) {
  if(typeof text !== 'string') {
    return '';
  }
  for(const line of text.split(/\r?\n/)) {
    const trimmed = line.replace(/[ \t]+/g, ' ').trim();
    if(trimmed) {
      return trimmed;
    }
  }
  return '';
}

function clampPipTitle(text, maxLength = PIP_TITLE_MAX_LENGTH) {
  if(text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, maxLength - 1).trimEnd()}…`;
}

function getMediaFileName(media) {
  if(!media || typeof media !== 'object') {
    return '';
  }
  if(typeof media.file_name === 'string' && media.file_name.trim()) {
    return media.file_name;
  }
  if(Array.isArray(media.attributes)) {
    const filenameAttr = media.attributes.find((attr) => attr?._ === 'documentAttributeFilename' && typeof attr.file_name === 'string' && attr.file_name.trim());
    if(filenameAttr) {
      return filenameAttr.file_name;
    }
  }
  return '';
}

export function resolveVideoPipTitle({title, message, media, fallback = APP_TITLE} = {}) {
  const candidates = [
    title,
    message?.message,
    getMediaFileName(media)
  ];
  for(const raw of candidates) {
    const firstLine = extractFirstNonEmptyLine(raw);
    if(!firstLine) {
      continue;
    }
    const sanitized = sanitizeAppTitle(firstLine, '');
    if(sanitized) {
      return clampPipTitle(sanitized);
    }
  }
  return fallback;
}

export function isNativePipSupported() {
  const host = getPlatformHost();
  return Boolean(host.isNative && host.pip?.supported);
}

export function isElectronPipSupported() {
  const host = getPlatformHost();
  return Boolean(host.isNative && host.isDesktop && host.pip?.supported);
}

export function computeElectronPipSize(width, height) {
  const safeW = Number(width) > 0 ? Number(width) : 16;
  const safeH = Number(height) > 0 ? Number(height) : 9;
  const ratio = Math.max(0.45, Math.min(2.4, safeW / safeH));
  if(ratio >= 1) {
    const w = 480;
    return {width: w, height: Math.max(180, Math.round(w / ratio))};
  }
  const h = 420;
  return {width: Math.max(260, Math.round(h * ratio)), height: h};
}

export function createPipIconSvg(doc, pathD, className) {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('fill', 'currentColor');
  svg.setAttribute('aria-hidden', 'true');
  if(className) {
    svg.setAttribute('class', className);
  }
  const path = doc.createElementNS(svgNS, 'path');
  path.setAttribute('d', pathD);
  svg.append(path);
  return svg;
}
