export default function isTargetAnInput(target) {
    return !!target && (target.tagName === 'INPUT' && !['checkbox', 'radio'].includes(target.type)) || target.isContentEditable;
}
