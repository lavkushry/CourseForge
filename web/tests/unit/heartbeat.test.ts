import { describe, expect, it } from 'vitest';
import {
  CAPACITY_DOC_PULSE_PERIOD_S,
  HEARTBEAT_MAX_MS,
  HEARTBEAT_MIN_MS,
  LEASE_HOLD_TTL_MS,
  heartbeatDelayMs,
} from '../../src/player/heartbeat';

describe('player heartbeat vs LeaseHoldTTL', () => {
  it('keeps jittered delay within 4–5s and safely under the 40s lease hold', () => {
    expect(HEARTBEAT_MAX_MS).toBe(5_000);
    expect(CAPACITY_DOC_PULSE_PERIOD_S).toBe(5);
    expect(HEARTBEAT_MAX_MS).toBeLessThan(LEASE_HOLD_TTL_MS);
    // ≥8× headroom under TTL so a few missed/retried pulses still refresh the lease
    // (Odysee 64×120s: synced 8s failed; staggered ≤5s passed).
    expect(LEASE_HOLD_TTL_MS / HEARTBEAT_MAX_MS).toBeGreaterThanOrEqual(8);

    expect(heartbeatDelayMs(() => 0)).toBe(HEARTBEAT_MIN_MS);
    expect(heartbeatDelayMs(() => 1)).toBe(HEARTBEAT_MAX_MS);
    expect(heartbeatDelayMs(() => 0.5)).toBe(4_500);

    for (let i = 0; i <= 20; i++) {
      const delay = heartbeatDelayMs(() => i / 20);
      expect(delay).toBeGreaterThanOrEqual(HEARTBEAT_MIN_MS);
      expect(delay).toBeLessThanOrEqual(HEARTBEAT_MAX_MS);
    }
  });
});
