const MAX_PATTERN_LENGTH = 200;
export function compileShadowHide(pattern) {
    var _a, _b;
    if (!pattern || pattern.length > MAX_PATTERN_LENGTH) {
        return undefined;
    }
    if (((_b = (_a = pattern.match(/\.\*/g)) === null || _a === void 0 ? void 0 : _a.length) !== null && _b !== void 0 ? _b : 0) >= 3 || /\+\+|\{[0-9]{4,}\}/.test(pattern)) {
        return undefined;
    }
    try {
        return new RegExp(pattern, 'i');
    }
    catch (error) {
        return undefined;
    }
}
export function matchesShadowHide(rules, text) {
    if (!text || !(rules === null || rules === void 0 ? void 0 : rules.length)) {
        return false;
    }
    return rules.some((rule) => { var _a; return rule.enabled && !!((_a = compileShadowHide(rule.pattern)) === null || _a === void 0 ? void 0 : _a.test(text)); });
}
export function createShadowHideRule(pattern) {
    if (!compileShadowHide(pattern)) {
        return undefined;
    }
    return { id: `shadow:${Date.now()}`, pattern, enabled: true };
}
export function exportShadowHideRules(rules) {
    return JSON.stringify(rules !== null && rules !== void 0 ? rules : [], null, 2);
}
export function importShadowHideRules(raw) {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
        throw new Error('Invalid shadow-hide export');
    }
    return parsed.filter((rule) => typeof (rule === null || rule === void 0 ? void 0 : rule.pattern) === 'string' && compileShadowHide(rule.pattern)).map((rule) => ({
        id: typeof rule.id === 'string' ? rule.id : `shadow:${Date.now()}`,
        pattern: rule.pattern,
        enabled: rule.enabled !== false
    }));
}
