package playback

import "time"

// LeaseHoldTTL is how long a playback_leases row stays valid without a visible
// pulse/claim refresh. Long Ranges and k6 holds must heartbeat within this
// window or the gateway returns lease conflict (HTTP 409), not media busy.
// Documented in research §5 ("Lease TTL vs long Range"); keep SQL/Go sites in sync.
const LeaseHoldTTL = 40 * time.Second

// RecommendedClientPulseMax is the upper bound for product/player keepalive
// (web/src/player/heartbeat.ts HEARTBEAT_MAX_MS). Keep ≥8× headroom under
// LeaseHoldTTL. Evidence: Odysee 64×120s multi-learner — synchronized ~8s
// pulses failed under load; staggered ≤5s + retry passed.
const RecommendedClientPulseMax = 5 * time.Second

// leaseHoldExpiry returns now+LeaseHoldTTL for parameterized INSERT/UPDATE.
func leaseHoldExpiry(now time.Time) time.Time {
	return now.UTC().Add(LeaseHoldTTL)
}
