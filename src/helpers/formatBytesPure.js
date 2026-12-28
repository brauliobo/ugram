const UNIT_COUNT = 6;
const PURE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];

export function formatBytesParts(bytes, decimals = 'auto') {
  if(bytes === 0) {
    return {unitIndex: 0, value: 0};
  }
  const strictDecimals = decimals === 'auto';
  const k = 1024;
  const unitIndex = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), UNIT_COUNT - 1);
  const resolvedDecimals = decimals === 'auto' ? Math.max(0, unitIndex - 1) : decimals;
  const dm = Math.max(0, resolvedDecimals);
  const fixed = (bytes / Math.pow(k, unitIndex)).toFixed(dm);
  return {
    unitIndex,
    value: strictDecimals ? fixed : parseFloat(fixed)
  };
}

export default function formatBytesPure(bytes, decimals = 'auto') {
  if(bytes === 0) {
    return '0 B';
  }
  const {unitIndex, value} = formatBytesParts(bytes, decimals);
  return `${value} ${PURE_UNITS[unitIndex]}`;
}
