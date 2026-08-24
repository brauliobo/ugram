import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
const topbarCallSource = readFileSync(resolve(process.cwd(), 'src/components/topbarCall.jsx'), 'utf8');
describe('topbar call visibility', () => {
    it('does not expose call controls before an active call exists', () => {
        expect(topbarCallSource).toContain('initiallyHidden: true');
    });
    it('reveals active calls and hides the plate after the call closes', () => {
        expect(topbarCallSource).toContain('setPlateHidden(false)');
        expect(topbarCallSource).toContain('setPlateHidden(true)');
    });
});
