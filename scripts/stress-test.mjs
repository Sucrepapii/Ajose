/**
 * Àjọṣe + Mono Safe Local Stress Test Harness
 * ----------------------------------------------------------------------------
 * NEVER touches live Mono production billing/bank APIs or real user accounts.
 * Tests against local Next.js server + local Mock Mono NIBSS Latency Simulator.
 *
 * Scenarios:
 *  1. Mono Webhook Burst Storm (30 simultaneous callbacks from Mono IP)
 *  2. Auth / Brute-Force Burst Stress (40 concurrent POST /api/auth/login)
 *  3. High-Concurrency Mixed Traffic (100 concurrent SSR + API requests)
 *  4. Cron Sweep Unauthorized & Concurrency Guard Check
 *  5. Simulated Mono NIBSS Congestion & Webhook Replay Race Stress
 *
 * Usage:
 *   node scripts/stress-test.mjs --base-url=http://127.0.0.1:3099
 */

import http from "http";

const argBase = process.argv.find((a) => a.startsWith("--base-url="));
const BASE_URL = argBase ? argBase.split("=")[1] : "http://127.0.0.1:3099";

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

function summarize(name, results, elapsedMs) {
  const latencies = results.map((r) => r.ms).sort((a, b) => a - b);
  const statusCounts = {};
  for (const r of results) {
    const key = String(r.status);
    statusCounts[key] = (statusCounts[key] || 0) + 1;
  }
  const rps = elapsedMs > 0 ? ((results.length / elapsedMs) * 1000).toFixed(1) : "0";
  return {
    scenario: name,
    total: results.length,
    elapsedMs: Math.round(elapsedMs),
    rps: Number(rps),
    p50Ms: Math.round(percentile(latencies, 50)),
    p95Ms: Math.round(percentile(latencies, 95)),
    p99Ms: Math.round(percentile(latencies, 99)),
    maxMs: Math.round(latencies[latencies.length - 1] || 0),
    statuses: statusCounts,
  };
}

async function timedFetch(url, options = {}) {
  const start = performance.now();
  try {
    const res = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(15000),
    });
    await res.text().catch(() => "");
    return { status: res.status, ms: performance.now() - start, headers: res.headers };
  } catch (err) {
    return { status: "ERR:" + (err.name || "NET"), ms: performance.now() - start };
  }
}

async function runPool(tasks, concurrency) {
  const results = new Array(tasks.length);
  let cursor = 0;
  async function worker() {
    while (true) {
      const i = cursor++;
      if (i >= tasks.length) break;
      results[i] = await tasks[i]();
    }
  }
  const start = performance.now();
  await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, worker));
  return { results, elapsedMs: performance.now() - start };
}

/**
 * Local Mock Mono Gateway simulating Nigerian NIBSS conditions:
 * - 60% normal (180-450ms)
 * - 20% slow NIBSS bank (1200-2200ms)
 * - 10% Mono 429 rate-limit response
 * - 10% Bank 502 decline/gateway glitch
 */
function startMockMonoServer() {
  return new Promise((resolve) => {
    let totalCalls = 0;
    let duplicateRefs = 0;
    const seenRefs = new Set();

    const server = http.createServer((req, res) => {
      let raw = "";
      req.on("data", (chunk) => (raw += chunk));
      req.on("end", () => {
        totalCalls++;
        let body = {};
        try { body = JSON.parse(raw || "{}"); } catch {}
        if (body.reference) {
          if (seenRefs.has(body.reference)) duplicateRefs++;
          seenRefs.add(body.reference);
        }

        const roll = Math.random();
        const delay = roll < 0.6 ? 180 + Math.random() * 270 : roll < 0.8 ? 1200 + Math.random() * 1000 : 120;

        setTimeout(() => {
          res.setHeader("Content-Type", "application/json");
          if (roll >= 0.8 && roll < 0.9) {
            res.statusCode = 429;
            res.end(JSON.stringify({ status: "failed", message: "Too many requests to Mono API" }));
            return;
          }
          if (roll >= 0.9) {
            res.statusCode = 502;
            res.end(JSON.stringify({ status: "failed", message: "NIBSS upstream timeout" }));
            return;
          }
          res.statusCode = 200;
          res.end(JSON.stringify({
            status: "successful",
            data: { id: `mock_mono_${totalCalls}`, reference: body.reference || `ref_${totalCalls}` },
            message: "Debit processed (mock)",
          }));
        }, delay);
      });
    });

    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        getStats: () => ({ totalCalls, uniqueRefs: seenRefs.size, duplicateRefs }),
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

async function main() {
  console.log(`\n=== Àjọṣe + Mono Local Stress Test Suite ===`);
  console.log(`Target: ${BASE_URL}\n`);

  const reports = [];

  // 1. MONO WEBHOOK BURST STORM (simulates Mono sending 30 callbacks in 1s from 1 Mono IP)
  {
    const tasks = Array.from({ length: 30 }, (_, i) => () =>
      timedFetch(`${BASE_URL}/api/mono/webhook`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "54.229.100.10", // Single Mono webhook egress IP
          "mono-webhook-secret": "stress_test_invalid_sig",
        },
        body: JSON.stringify({
          event: "direct_debit.successful",
          data: { reference: `swp_stress_${i}`, amount: 5000000 },
        }),
      })
    );
    const { results, elapsedMs } = await runPool(tasks, 15);
    reports.push(summarize("1. Mono Webhook Burst Storm (30 reqs, 1 Mono IP)", results, elapsedMs));
  }

  // 2. MONO API ENDPOINT FLOOD (25 concurrent mandate/bvn probes from single attacker IP)
  {
    const tasks = Array.from({ length: 25 }, () => () =>
      timedFetch(`${BASE_URL}/api/mono/mandate/initiate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "197.210.55.99",
        },
        body: JSON.stringify({ groupId: "stress-group" }),
      })
    );
    const { results, elapsedMs } = await runPool(tasks, 10);
    reports.push(summarize("2. Mono Mandate Flood (25 reqs, 1 IP -> Expect 429/401)", results, elapsedMs));
  }

  // 3. AUTH BRUTE-FORCE BURST (30 concurrent login probes from 1 IP)
  {
    const tasks = Array.from({ length: 30 }, () => () =>
      timedFetch(`${BASE_URL}/api/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "102.89.10.22",
        },
        body: JSON.stringify({ email: "nonexistent-stress@example.com", password: "wrongpassword123" }),
      })
    );
    const { results, elapsedMs } = await runPool(tasks, 10);
    reports.push(summarize("3. Auth Login Flood (30 reqs, 1 IP -> Expect 429)", results, elapsedMs));
  }

  // 4. DISTRIBUTED PUBLIC TRAFFIC (80 concurrent requests from 80 unique user IPs)
  {
    const paths = ["/login", "/signup", "/about", "/api/cron/sweep"];
    const tasks = Array.from({ length: 80 }, (_, i) => () =>
      timedFetch(`${BASE_URL}${paths[i % paths.length]}`, {
        method: "GET",
        headers: {
          "x-forwarded-for": `105.112.${Math.floor(i / 250)}.${(i % 250) + 1}`,
        },
      })
    );
    const { results, elapsedMs } = await runPool(tasks, 20);
    reports.push(summarize("4. Distributed Mixed Traffic (80 reqs, 80 IPs, 20 conc)", results, elapsedMs));
  }

  // 5. MOCK MONO NIBSS DEBIT BATCH SIMULATION (50 members across 5 circles, concurrency 10)
  {
    const mockMono = await startMockMonoServer();
    try {
      const tasks = Array.from({ length: 50 }, (_, i) => () =>
        timedFetch(`${mockMono.url}/v3/payments/mandates/mnd_${i}/debit`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "mono-sec-key": "mock_key" },
          body: JSON.stringify({
            amount: 5000000,
            narration: `Ajose Stress Turn 1`,
            reference: `swpstress${i}`,
          }),
        })
      );
      const { results, elapsedMs } = await runPool(tasks, 10);
      const rep = summarize("5. Mock Mono NIBSS Debit Batch (50 debits, 10 conc)", results, elapsedMs);
      rep.mockMonoStats = mockMono.getStats();
      reports.push(rep);
    } finally {
      await mockMono.close();
    }
  }

  console.log(JSON.stringify(reports, null, 2));
}

main().catch((err) => {
  console.error("Stress test failed:", err);
  process.exit(1);
});
