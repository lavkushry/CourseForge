/**
 * Playback lease keepalive schedule for the TypeScript player.
 *
 * Server hold without a visible pulse is `playback.LeaseHoldTTL` = 40s
 * (`backend/internal/playback/lease_hold.go`). Heartbeats must land with
 * margin under load — synchronized multi-learner probes at 8s missed refreshes
 * (Odysee 64×120s v1: ~50% Range fail / synthetic pulse fails); staggered
 * ≤5s keepalive with retry passed (64×120s v2: 0% fail, pulse_fail=0).
 *
 * Interval is base + jitter so tabs do not stampede the shared pulse path.
 * Max delay is HEARTBEAT_MAX_MS (≤5s), well under the 40s lease hold.
 */
export const HEARTBEAT_MIN_MS = 4_000;
export const HEARTBEAT_JITTER_MS = 1_000;
export const HEARTBEAT_MAX_MS = HEARTBEAT_MIN_MS + HEARTBEAT_JITTER_MS;
/**
 * Capacity-doc open-model / all-viewing offered pulse period (seconds, mean).
 * Matches HEARTBEAT_MAX_MS and playback.RecommendedClientPulseMax — re-versioned
 * 2026-11-16 from the prior 10s fixture assumption. Not a measured 10k rate.
 */
export const CAPACITY_DOC_PULSE_PERIOD_S = HEARTBEAT_MAX_MS / 1_000;
/** Documented server lease hold (ms) — keep in sync with playback.LeaseHoldTTL. */
export const LEASE_HOLD_TTL_MS = 40_000;

export function heartbeatDelayMs(random: () => number): number {
  const unit = Math.min(1, Math.max(0, random()));
  return HEARTBEAT_MIN_MS + unit * HEARTBEAT_JITTER_MS;
}
