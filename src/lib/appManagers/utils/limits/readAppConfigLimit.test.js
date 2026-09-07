import {describe, expect, it} from 'vitest';
import readAppConfigLimit from './readAppConfigLimit';

describe('readAppConfigLimit', () => {
  it('reads default and premium keys from a snapshot', () => {
    const appConfig = {
      recommended_channels_limit_default: 10,
      recommended_channels_limit_premium: 100
    };
    expect(readAppConfigLimit(appConfig, 'recommendedChannels', false)).toBe(10);
    expect(readAppConfigLimit(appConfig, 'recommendedChannels', true)).toBe(100);
  });
});
