export default function resolveValue(value) {
  return typeof value === 'function' ? value() : value;
}
