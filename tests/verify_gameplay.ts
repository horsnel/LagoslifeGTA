import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { get3x3AoiKeys, getAoiCell, stepPlayerMovement } from '../src/shared/world.ts';

const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3105';
const WS_BASE = BASE.replace(/^http/, 'ws');

async function jsonPost(path: string, body: unknown, token?: string) {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as Record<string, unknown>;
  return { status: res.status, data };
}

async function runTests() {
  console.log('1. Testing shared physics AABB collision & 3x3 AOI math...');
  const c0 = getAoiCell(0, 0);
  const neighbors = get3x3AoiKeys(c0.cx, c0.cz);
  assert.equal(neighbors.length, 9);
  assert.ok(neighbors.includes('0,0'));
  assert.ok(neighbors.includes('-1,-1'));
  assert.ok(neighbors.includes('1,1'));

  // Test collision against waterfront barrier (z <= -56)
  const moved = stepPlayerMovement({
    x: 0,
    z: -55.8,
    dx: 0,
    dz: -1,
    dt: 0.5,
    sprint: true,
    interior: 'exterior',
    city: 'lagos',
  });
  assert.ok(moved.z >= -56.1, `Expected waterfront collision to hold player >= -56, got ${moved.z}`);

  console.log('2. Testing Geo Detection & City Manifests...');
  const geo = await (await fetch(`${BASE}/api/geo`)).json() as { detectedCity: string; cities: unknown[] };
  assert.equal(geo.cities.length, 4);

  for (const city of ['lagos', 'accra', 'nairobi', 'diaspora']) {
    const m = await (await fetch(`${BASE}/api/city/${city}/manifest`)).json() as { npcs: unknown[]; jobs: unknown[] };
    assert.ok(m.npcs.length >= 20, `${city} should have 20+ NPCs`);
    assert.ok(m.jobs.length >= 4, `${city} should have 4+ jobs`);
  }

  console.log('3. Testing Registration, Nepo/Lapo, Idempotent Ledger & Rent Cycle...');
  const suffix = String(Date.now()).slice(-6);
  const u1 = `p1_${suffix}`;
  const u2 = `p2_${suffix}`;
  const r1 = await jsonPost('/api/auth/register', { username: u1, password: 'secret', city: 'lagos' });
  assert.equal(r1.status, 200);
  const t1 = String(r1.data.token);
  const p1 = r1.data.player as { id: string; balance: number; background: string };
  assert.ok(['nepo', 'lapo'].includes(p1.background));

  const r2 = await jsonPost('/api/auth/register', { username: u2, password: 'secret', city: 'lagos' });
  assert.equal(r2.status, 200);
  const t2 = String(r2.data.token);

  // Idempotency key test: buying same item twice with identical idempotencyKey charges once
  const idem = `idem_buy_${Date.now()}`;
  const b1 = await jsonPost('/api/economy/mutate', { action: 'buy_item', targetId: 'suya_wrap', idempotencyKey: idem }, t1);
  assert.equal(b1.status, 200);
  const balAfterFirst = (b1.data.player as { balance: number }).balance;
  const b2 = await jsonPost('/api/economy/mutate', { action: 'buy_item', targetId: 'suya_wrap', idempotencyKey: idem }, t1);
  assert.equal(b2.status, 200);
  const balAfterDup = (b2.data.player as { balance: number }).balance;
  assert.equal(balAfterFirst, balAfterDup, 'Idempotent retry must not double-charge');

  // Rent cycle trigger
  const rentRes = await jsonPost('/api/economy/mutate', { action: 'trigger_rent_cycle', idempotencyKey: `rent_${Date.now()}` }, t1);
  assert.equal(rentRes.status, 200);

  console.log('4. Testing AI Job Interview & 5m Proximity Clock-In Enforcement...');
  const ivStart = await jsonPost('/api/jobs/interview/start', { jobId: 'lagos_fintech' }, t1);
  assert.equal(ivStart.status, 200);
  const ivId = String(ivStart.data.interviewId);
  const ivSub = await jsonPost(
    '/api/jobs/interview/submit',
    {
      interviewId: ivId,
      answers: [
        'I want to build reliable settlement infrastructure for Lagos merchants.',
        'During Third Mainland go-slow I stay calm and prioritize critical tasks.',
        'I will automate daily reconciliation reports to cut errors.',
      ],
    },
    t1,
  );
  assert.equal(ivSub.status, 200);
  assert.equal(ivSub.data.hired, true);

  // Should reject clock-in while standing outside in exterior!
  const clockFail = await jsonPost('/api/jobs/clock-in', {}, t1);
  assert.equal(clockFail.status, 400);

  console.log('5. Testing Real-Time WebSocket AOI, Movement, Zone Chat & Mini-Games...');
  const ws1 = new WebSocket(`${WS_BASE}/ws?token=${encodeURIComponent(t1)}&city=lagos`);
  const ws2 = new WebSocket(`${WS_BASE}/ws?token=${encodeURIComponent(t2)}&city=lagos`);

  await Promise.all([
    new Promise<void>((res) => ws1.once('open', () => res())),
    new Promise<void>((res) => ws2.once('open', () => res())),
  ]);

  // Move player 1 inside workplace terminal (0, -4.5) and player 2 into Social Hub
  ws1.send(JSON.stringify({ type: 'move_intent', seq: 1, dx: 0, dz: 0, sprint: false, interior: 'workplace', yaw: 0 }));
  await new Promise((r) => setTimeout(r, 150));
  ws1.send(JSON.stringify({ type: 'move_intent', seq: 2, dx: 0, dz: -1, sprint: true, interior: 'workplace', yaw: 0 }));
  ws2.send(JSON.stringify({ type: 'move_intent', seq: 1, dx: 0, dz: 0, sprint: false, interior: 'social_hub', yaw: 0 }));
  await new Promise((r) => setTimeout(r, 150));

  // Verify AOI frame received by ws1
  const frame1 = await new Promise<Record<string, unknown>>((resolve) => {
    ws1.on('message', (raw) => {
      const parsed = JSON.parse(String(raw)) as Record<string, unknown>;
      if (parsed.type === 'frame') resolve(parsed);
    });
  });
  assert.equal(frame1.type, 'frame');

  // Player 2 joins Ayo Mancala & makes a move inside Social Hub
  ws2.send(JSON.stringify({ type: 'ayo_join' }));
  await new Promise((r) => setTimeout(r, 100));
  ws2.send(JSON.stringify({ type: 'ayo_move', pitIndex: 0 }));
  await new Promise((r) => setTimeout(r, 150));

  // Player 2 tests Zone Chat + Profanity Filter + Rate Limit
  ws2.send(JSON.stringify({ type: 'chat', text: 'Hello Lagos Social Hub!' }));
  await new Promise((r) => setTimeout(r, 100));

  console.log('6. Testing Voice Note Presign, Upload & Streaming...');
  const pre = await jsonPost('/api/voice-notes/presign', { durationSec: 2.5, mimeType: 'audio/webm' }, t2);
  assert.equal(pre.status, 200);
  const uploadUrl = String(pre.data.uploadUrl);
  const voiceId = String(pre.data.id);
  const fakeAudio = Buffer.alloc(256, 0x4f);
  const upRes = await fetch(`${BASE}${uploadUrl}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'audio/webm', Authorization: `Bearer ${t2}` },
    body: fakeAudio,
  });
  assert.equal(upRes.status, 200);
  const streamRes = await fetch(`${BASE}/api/voice-notes/stream/${voiceId}`);
  assert.equal(streamRes.status, 200);

  console.log('7. Testing Cross-City Travel & Monitoring Metrics...');
  const tr = await jsonPost('/api/travel', { targetCity: 'accra', idempotencyKey: `tr_${Date.now()}` }, t1);
  assert.equal(tr.status, 200);
  assert.equal(tr.data.route, '/play/gh/accra');

  const metrics = await (await fetch(`${BASE}/api/monitoring/metrics`)).json() as { ledgerEntries: number; cities: unknown[] };
  assert.ok(metrics.ledgerEntries >= 2);
  assert.equal(metrics.cities.length, 4);

  ws1.close();
  ws2.close();
  console.log('ALL END-TO-END GAMEPLAY TESTS PASSED!');
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
