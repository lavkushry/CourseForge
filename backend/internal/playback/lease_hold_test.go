package playback

import (
	"testing"
	"time"
)

func TestLeaseHoldTTLMatchesLongRangeDoc(t *testing.T) {
	if LeaseHoldTTL != 40*time.Second {
		t.Fatalf("LeaseHoldTTL=%v want 40s (pulse keepalive contract)", LeaseHoldTTL)
	}
	now := time.Date(2026, 11, 15, 12, 0, 0, 0, time.UTC)
	got := leaseHoldExpiry(now)
	want := now.Add(40 * time.Second)
	if !got.Equal(want) {
		t.Fatalf("leaseHoldExpiry=%v want %v", got, want)
	}
}

func TestRecommendedClientPulseMaxUnderLeaseHoldTTL(t *testing.T) {
	if RecommendedClientPulseMax != 5*time.Second {
		t.Fatalf("RecommendedClientPulseMax=%v want 5s (player HEARTBEAT_MAX_MS)", RecommendedClientPulseMax)
	}
	if RecommendedClientPulseMax >= LeaseHoldTTL {
		t.Fatalf("client pulse max %v must be < LeaseHoldTTL %v", RecommendedClientPulseMax, LeaseHoldTTL)
	}
	if LeaseHoldTTL/RecommendedClientPulseMax < 8 {
		t.Fatalf("want ≥8× TTL headroom, got LeaseHoldTTL/pulseMax=%d", LeaseHoldTTL/RecommendedClientPulseMax)
	}
}
