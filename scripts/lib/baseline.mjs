import {writeFileSync} from 'node:fs';

export function evaluateBaseline(counts, baseline, guidance, zeroRules = new Set()) {
  const regressions = [];
  const staleHigh = [];

  for(const rule of Object.keys(guidance)) {
    const current = counts[rule] ?? 0;
    const expected = zeroRules.has(rule) ? 0 : (baseline?.[rule] ?? 0);
    if(current > expected) {
      regressions.push({
        rule,
        current,
        baseline: expected,
        delta: current - expected,
        guidance: guidance[rule]
      });
    } else if(current < expected) {
      staleHigh.push({
        rule,
        current,
        baseline: expected,
        delta: expected - current
      });
    }
  }

  return {
    ok: regressions.length === 0 && staleHigh.length === 0,
    regressions,
    staleHigh
  };
}

export function writeBaseline(path, baseline) {
  writeFileSync(path, `${JSON.stringify(baseline, null, 2)}\n`);
}
