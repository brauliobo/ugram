export type UgramShadowHideRule = {
  id:      string,
  pattern: string,
  enabled: boolean
};

const MAX_PATTERN_LENGTH = 200;

export function compileShadowHide(pattern: string) {
  if(!pattern || pattern.length > MAX_PATTERN_LENGTH) {
    return undefined;
  }

  if((pattern.match(/\.\*/g)?.length ?? 0) >= 3 || /\+\+|\{[0-9]{4,}\}/.test(pattern)) {
    return undefined;
  }

  try {
    return new RegExp(pattern, 'i');
  } catch(error) {
    return undefined;
  }
}

export function matchesShadowHide(rules: UgramShadowHideRule[] | undefined, text: string) {
  if(!text || !rules?.length) {
    return false;
  }

  return rules.some((rule) => rule.enabled && !!compileShadowHide(rule.pattern)?.test(text));
}

export function createShadowHideRule(pattern: string): UgramShadowHideRule | undefined {
  if(!compileShadowHide(pattern)) {
    return undefined;
  }

  return {id: `shadow:${Date.now()}`, pattern, enabled: true};
}

export function exportShadowHideRules(rules: UgramShadowHideRule[] | undefined) {
  return JSON.stringify(rules ?? [], null, 2);
}

export function importShadowHideRules(raw: string) {
  const parsed = JSON.parse(raw) as UgramShadowHideRule[];
  if(!Array.isArray(parsed)) {
    throw new Error('Invalid shadow-hide export');
  }

  return parsed.filter((rule) => typeof rule?.pattern === 'string' && compileShadowHide(rule.pattern)).map((rule) => ({
    id:      typeof rule.id === 'string' ? rule.id : `shadow:${Date.now()}`,
    pattern: rule.pattern,
    enabled: rule.enabled !== false
  }));
}
