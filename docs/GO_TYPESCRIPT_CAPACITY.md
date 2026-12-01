# Capacity contract: 10,000 concurrent learners

Status: proposed acceptance criteria, not measured results. Workload pulse period
re-versioned **2026-11-16** to match product keepalive (**jittered 4–5s**, design
mean **5s**). Companion to [the rewrite plan](GO_TYPESCRIPT_REWRITE_PLAN.md).

## Workload definitions

Distinguish registered accounts, authenticated active learners, simultaneous media
transfers, requests per second, and running AI/lab jobs. A virtual user in an HTTP
test is not proof of a decoded video playing in a browser.

The target is 10,000 concurrent active learner sessions. Test both a mixed workload
and an all-viewing workload. These profiles are versioned with the product pulse
contract (`web/src/player/heartbeat.ts`, `playback.RecommendedClientPulseMax`) and
must be adjusted again if real usage evidence changes them. **Passing local samples
is not a 10k claim.**

| Profile | Offered workload (v2026-11-16) |
| --- | --- |
| Mixed learner load | 8,000 viewing sessions with one pulse/**5s** (jittered 4–5s); 2,000 browsing learners with one action/5s; 20 new lesson starts/s and 10 note/progress writes/s |
| All-viewing load | 10,000 viewing sessions with one pulse/**5s** (jittered 4–5s); 20 starts/s, 20 seeks/s and 10 pause/resume transitions/s, including gateway authorization checks |
| Browsing action mix | 50% paginated catalog/detail, 25% search, 25% dashboard/progress; count actual HTTP calls per action |
| Login burst | 10,000 distinct accounts over five minutes (~33.3 sign-ins/s); separate real password verification budget |
| Reconnect storm | 2,000 viewers reconnect over 30s with jitter; enforce the configured upstream admission limits |
| Expensive jobs | Independently configured AI/import/lab submissions and worker capacity; queue instead of running one job per learner |

Use seeded synthetic accounts with distinct sessions and authorization scopes.
Include an initial catalog near the recorded 210-lecture installation, then a growth
fixture of 100,000 accounts, 10,000 lessons and 1 million progress/telemetry records.
Benchmark both hot-course concentration and distributed course access, warm/cold
caches, and allowed/denied requests. Record query plans and cache hit rates.

## Arithmetic that drives the design

The TypeScript player keepalive is a **jittered 4–5s** heartbeat
(`web/src/player/heartbeat.ts`; Go `RecommendedClientPulseMax=5s`), chosen to stay
well under `playback.LeaseHoldTTL` (**40s**) under multi-learner load. Evidence: live
Odysee **64×120s** at MaxTransfers failed with synchronized ~8s pulses (v1) and
passed with staggered ≤5s + retry (v2). Jitter desynchronizes tabs so shared-IP / DB
pulse paths are less likely to stampede.

Open-model / all-viewing arithmetic now uses the **same 5s mean** as the product
default. At 10,000 viewers that is about **2,000** periodic pulse POST/s before seeks
and browsing (`10,000 / 5`); mixed load ≈ `8,000 / 5 = 1,600` viewing pulses/s plus
browse actions. These are **design rates for the offered workload**, not measured
10k throughput. Database work must still be measured. Reducing requests does not
automatically reduce every write.

Do not store unbounded telemetry: **2,000** pulses/s is ~172.8 million pulses/day if
sustained. Keep the latest sequence/lease and interval aggregates transactionally,
retain bounded detailed events under explicit retention, and measure storage/WAL
growth. Never discard credit-bearing state before durable acknowledgement.

At an assumed 3 Mbps average bitrate, 10,000 simultaneous viewers require 30 Gbps
outbound media bandwidth and approximately the same inbound traffic through a
proxy. One hour is approximately 13.5 TB outbound, excluding protocol overhead.
These are illustrative decimal-unit calculations, not measured Odysee bitrates.
API replication alone cannot solve this network requirement.

The existing stream revalidation interval is ten seconds. Long-lived responses can
therefore add about 1,000 authorization checks/s at 10k transfers. New range requests
add checks of their own. Model revocation and lease validation load separately from
browser pulses; no cache may silently widen the access revocation contract.

## Provisional performance gates

Measure application latency at the external HTTPS entrypoint with a same-region
load generator; report network geography. Browser gates use the stated controlled
network/device profile. Provider and model timing are recorded separately.

| Operation | Initial target |
| --- | --- |
| Catalog/detail/dashboard reads | p95 ≤200ms; p99 ≤500ms |
| Pulse/note/progress writes | p95 ≤250ms; p99 ≤750ms; acknowledge only after durable commit |
| Text search | p95 ≤500ms; bounded page size and query duration |
| Password sign-in | p95 ≤1s at specified burst; preserve password-hash strength |
| API errors | Unexpected errors <0.1%; count unexpected 429/503 at target load as failures |
| Media first frame | p95 ≤3s warm source and ≤5s cold source on controlled 20 Mbps/50ms RTT profile with 3 Mbps fixture |
| Seek to frame | p95 ≤1.5s on the same fixture/profile |
| Playback quality | p95 per-session rebuffer ratio <1%; also report aggregate ratio; fatal playback sessions <0.1% of all authorized playback attempts, including startup failures |
| Revocation/takeover | Deny subsequent requests immediately after authoritative revocation; new Go target: cancel active proxy delivery within 10s, independently of arriving upstream chunks; exclude already buffered bytes |
| Durability/isolation | No lost acknowledged writes, double watch credit, cross-user data access, or stale-worker commits |

The media timings above are controlled-test goals. Live Odysee results must report
cold preparation, provider errors and network conditions separately. A simulator pass
is not live-provider capacity evidence. AI generation has no borrowed API latency
promise; report queue delay, first token and completion by model/hardware.

For rebuffer ratio, divide buffering duration after first frame by wall time spent
playing or buffering, excluding intentional pauses and seeks. Use five-minute media
sessions and report seeks separately. Collect at least 100 playback sessions per
browser/network/cache profile across the target-load runs for latency percentiles.
At least 4,000 playback attempts per release profile are needed for a meaningful
initial fatal-rate check; report count and a 95% binomial confidence interval, with
its upper bound below 0.1% for that gate. Sparse live samples receive a sample-only
verdict and cannot establish the fatal-rate target.

The old gateway rechecks while chunks arrive; its nominal ten-second interval is not
a proven hard disconnect bound during a stalled upstream read. The Go target requires
an independent revalidation timer/cancellation path and a stalled-stream test.

No-lost-acknowledged-writes covers process crashes and database restart with durable
storage and commit flushes enabled. Surviving loss of the primary's storage with zero
loss additionally requires a verified synchronous replication/failover design.
Until hosting is selected, catastrophic primary loss has an unresolved recovery point
objective; backup restore alone must not be described as zero-loss failover.

## Bounded concurrency requirements

- Every Go goroutine has an owner, exit path and cancellation. Requests and upstream
  calls have deadlines; limit body size, pagination, event batches and retry queues.
- Explicit database pool budget across *all* API, gateway-authorization and worker
  replicas. For example, 4 API replicas ×24 connections + 16 worker connections +
  8 operational connections =120 total; this is a starting experiment, not sizing
  evidence. Recompute before adding replicas and reserve database maintenance capacity.
- Do not hold a database connection/transaction while streaming bytes or running a
  model. Monitor pool wait, transaction duration, lock wait and query latency.
- Separate limits for password hashing, source resolution, media transfer, AI GPU
  jobs, transcription and labs. Choose each from resource measurements.
- Provider requests use host/global budgets, timeout/backoff and circuit breaking.
  Protect cold-cache starts from a resolution stampede across replicas.
- Player ownership and deduplication use shared transactional state; process-local
  locks, rate limits and session maps cannot enforce fleet-wide invariants.
- Job claiming uses short transactions, lease expiry and fencing tokens. Result
  publication is idempotent; retries do not duplicate artifacts or learning credit.
- During overload, return bounded, documented retry responses and retain durable
  state. Demonstrate recovery after pressure drops; no unbounded memory/queue growth.

[pgxpool](https://pkg.go.dev/github.com/jackc/pgx/v5/pgxpool) provides the shared Go
connection pool. PostgreSQL documents `SKIP LOCKED` as suitable for queue-like
consumers; it is not an appropriate consistency shortcut for learner records.
[PostgreSQL SELECT documentation](https://www.postgresql.org/docs/current/sql-select.html)

## Test sequence and evidence

1. Capture the old application baseline on an isolated fixture; record revision,
   dirty-tree status, hardware, data volume and excluded operations.
2. Measure one Go replica with controlled media. Use both closed learner sessions
   and open arrival-rate tests so slow responses do not silently lower offered load.
   Count dropped iterations and generator saturation as invalid/failing evidence.
   [k6 workload models](https://grafana.com/docs/k6/latest/using-k6/scenarios/concepts/open-vs-closed/)
3. Ramp 100 →1,000 →5,000 →10,000 sessions, holding each stage for ten minutes.
   At 10k, sustain 60 minutes, then run a two-hour soak on the selected configuration.
4. Exercise node loss, deploy draining, provider 429/503, slow/truncated streams,
   database pool saturation, PostgreSQL crash/restart, worker death,
   duplicate/reordered telemetry, expirations and reconnect storms. Compare committed
   acknowledgement IDs before/after recovery. If primary failover is in the deployment
   contract, inject it and verify its stated loss bound. Re-run correctness checks
   after each fault.
5. Stress above target in 25% increments until a gate fails or a resource limit is
   reached. Report highest repeatable passing load, the failing constraint and
   headroom. Choose an operating limit below the measured ceiling.
6. Run Chromium/Firefox/WebKit browser cohorts with deterministic decodable media,
   including mobile viewports and lifecycle faults. Test representative real mobile
   devices separately; viewport emulation alone is not device playback proof.
7. Validate a small live Odysee sample, then obtain an agreed provider test envelope
   before large live traffic. Keep high-volume tests on controlled infrastructure
   until that envelope is known. No production learner data or QA accounts required.

Use independent load-generator machines for full capacity tests and monitor their
CPU/network limits. A media simulator that returns tiny synthetic bodies only
validates protocol handling; bandwidth acceptance requires realistic byte rates and
duration. Large simulated streams test delivery; sampled browsers verify decoding.

Every report includes offered/completed RPS, active sessions/transfers, per-route
p50/p95/p99, HTTP/semantic failures, database CPU/IO/pool wait/WAL, Go CPU/RSS/GC/
goroutines, gateway bandwidth/open files, source cache behavior, provider responses,
browser first-frame/seek/rebuffer metrics, job queue ages and cost assumptions.

Record at least three repeatable target-load runs on the same configuration. Compare
language/implementation variants serially on shared hardware, not simultaneously.
## Open-model honesty (Cloud / local samples)

Measured API sticky/openish k6 waves, mixed-plane scrapes, and browser QoE cohorts are
**host-shared samples** with loadtest bypass and (often) mediasim FORCE. They are not
the capacity-doc **open model**: pinned cgroup/`cpu.max`, multi-host replicas, full
catalog+pulse mix without bypass, or a 10,000-learner claim. Report API latency, media
delivery, and AI/job throughput as **separate** verdicts. Live Odysee multi-learner
Range samples prove provider path only at the measured N — not CDN account-scale.

Publish separate verdicts: application target, media simulator target, sampled live
playback, and provider-approved live scale. Claim end-to-end 10k only when evidence
covers the complete path and the actual deployment.



### Playback lease hold TTL

Go constant `playback.LeaseHoldTTL` (**40s**) is the authoritative hold window
without a visible pulse. Long media Ranges must heartbeat within this TTL or the
gateway surfaces lease conflict (**409**), distinct from MaxTransfers **503 busy**
(`X-CourseForge-Media: busy`, `Retry-After` = `media.BusyRetryAfter`). Product
player keepalive is **4–5s jittered** (`HEARTBEAT_MAX_MS=5000`); capacity-doc offered
profiles use the same **5s** mean (`perf/workloads/open-model-v2026-11-16.json`).
Load probes should stagger pulses rather than fire N learners in lockstep (see
Odysee 64×120s v1/v2).

### Bypass-off samples vs open model

Sticky playback without `X-CourseForge-Loadtest` on loopback (`TrustProxy=false`)
shares one per-IP bucket (defaults ~120 RPS / 240 burst). Moderate sticky pulse
cohorts may record **0×429** under that budget; concurrent register bursts may
instead hit **503** admission/password-hash sheds — distinct from lease **409**
isolation. Prior fairness probes used a tightened RPS=10 API to force **429**
majorities. At higher load without bypass: concurrent register waves shed with **503** (admission/password-hash); a serial-seeded pulse storm sheds with **429** (per-IP rate limit) while **409** lease conflicts stay at zero — separate these codes in reports. None of these are the capacity-doc open model (pinned cgroup/`cpu.max`, multi-host, full catalog+pulse mix at target load).

### Rebuffer gate: sample vs full

Fail-closed harness: `web/scripts/qoe-rebuffer-gate.mjs` (uses `ratioExSeek`, shell
selectors, require all runs ok). **Full gate** remains: ≥100 sessions, ~5‑minute
media each, p95 per-session rebuffer ratio &lt;1%, seeks excluded. A **stepped**
mediasim cohort (e.g. N=20 × 8s steady) may PASS a looser local threshold and still
leave the full gate open — report both verdicts. Simulator PASS is not live Odysee
QoE. Mid-step N=20×30s once failed fail-closed at **17/20** when Vite-proxied
`/spatial` returned **503** and the `<video>` remounted empty (`readyState=0`);
player soft-503→vendored spatial + harness remount recovery restored **20/20** on
re-run and later **30/30** at the same 30s window — still not the full gate.
Live Odysee **64×120s** at MaxTransfers failed once (**50%** 403 / synthetic pulse-599)
with synchronized heartbeats; staggered **5s** pulse + retry re-ran at **0%** fail —
report both; still ≠ CDN scale.
