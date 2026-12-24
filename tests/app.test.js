'use strict';
const test = require('node:test');
const assert = require('node:assert');
const core = require('../lib/core');

function call(handler, url) {
  return new Promise((resolve) => {
    const headers = {};
    const res = {
      statusCode: 200,
      setHeader: (k, v) => { headers[k.toLowerCase()] = v; },
      end: (body) => resolve({ status: res.statusCode, headers, body: JSON.parse(body) }),
    };
    handler({ method: 'GET', url }, res);
  });
}

test('movement reads like a music chart', () => {
  assert.deepStrictEqual(core.movement(1, 3), { dir: 'up', amount: 2, label: '▲2' });
  assert.strictEqual(core.movement(5, 2).label, '▼3');
  assert.strictEqual(core.movement(4, null).label, 'NEW');
  assert.strictEqual(core.movement(4, 4).dir, 'same');
});

test('buildChart finds the biggest riser and counts new entries', () => {
  const chart = core.buildChart({ week_start: '2026-12-13', total: 3, rankings: [
    { id: 'a', name: 'A', rank: 1, score: 10.04, previous_rank: 1 },
    { id: 'b', name: 'B', rank: 2, score: 9, previous_rank: 6 },
    { id: 'c', name: 'C', rank: 3, score: 8, previous_rank: null },
  ] });
  assert.strictEqual(chart.hotRiser.name, 'B');
  assert.strictEqual(chart.newEntries, 1);
  assert.strictEqual(chart.rows[0].score, 10);
});

test('buildMatrix gives per-AI rates and each AI favourite', () => {
  const m = core.buildMatrix({
    surfaces: [{ model_id: 'x', name: 'X', role: 'scored' }, { model_id: 'y', name: 'Y', role: 'observed' }],
    rows: [
      { id: 'a', name: 'A', rank: 1, cells: [{ model_id: 'x', trials: 10, mentions: 9 }, { model_id: 'y', trials: 10, mentions: 1 }], total: { trials: 20, mentions: 10 } },
      { id: 'b', name: 'B', rank: 2, cells: [{ model_id: 'x', trials: 10, mentions: 5 }, { model_id: 'y', trials: 0, mentions: 0 }], total: { trials: 10, mentions: 5 } },
    ],
  });
  assert.deepStrictEqual(m.rows[0].rates, [0.9, 0.1]);
  assert.strictEqual(m.rows[1].rates[1], null);
  assert.strictEqual(m.favourites[0].top.name, 'A');
});

test('buildQuiz always includes the real #1 among four choices', () => {
  const chart = core.buildChart({ rankings: Array.from({ length: 10 }, (_, i) => ({ id: `e${i}`, name: `E${i}`, rank: i + 1, score: 10 - i, previous_rank: i + 1 })) });
  for (let seed = 1; seed < 30; seed++) {
    const q = core.buildQuiz(chart, seed);
    assert.strictEqual(q.choices.length, 4);
    assert.ok(q.choices.some((c) => c.id === q.answerId));
    assert.strictEqual(new Set(q.choices.map((c) => c.id)).size, 4);
  }
});

test('category list keeps national categories with enough brands', () => {
  const list = core.buildCategoryList({ categories: [
    { key: 'a', name_ko: '가', geo_mode: 'country', brands: 9, questions: 3 },
    { key: 'b', name_ko: '나', geo_mode: 'city', brands: 9, questions: 9 },
    { key: 'c', name_ko: '다', geo_mode: 'country', brands: 2, questions: 9 },
    { key: 'BAD KEY', name_ko: '라', geo_mode: 'country', brands: 9, questions: 9 },
  ] });
  assert.deepStrictEqual(list.map((c) => c.key), ['a']);
});

test('category list keeps national categories that GenRank marks with geo_mode null', () => {
  const list = core.buildCategoryList({ categories: [
    { key: 'services-restaurant-brands', name_ko: '외식 프랜차이즈', geo_mode: null, brands: 236, questions: 40 },
    { key: 'local-cafes', name_ko: '동네 카페', geo_mode: 'city', brands: 50, questions: 90 },
    { key: 'no-count', name_ko: '수 없음', geo_mode: null, questions: 5 },
    { key: 'products', name_ko: '제품', level: 1, geo_mode: null, brands: 50000, questions: 999 },
  ] });
  assert.deepStrictEqual(list.map((c) => c.key), ['services-restaurant-brands', 'no-count']);
});

test('without a key the route answers with marked sample data', async () => {
  delete process.env.GENRANK_API_KEY;
  const handler = require('../api/data');
  const r = await call(handler, '/api/data?route=rankings&key=sample-coffee');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.body.sample, true);
  assert.strictEqual(r.body.data.rows.length, 10);
  assert.match(r.body.data.rows[0].name, /^브랜드/);
  assert.strictEqual(r.headers['cache-control'], 'no-store');
});

test('route rejects unknown routes and bad keys, so it is not an open proxy', async () => {
  const handler = require('../api/data');
  assert.strictEqual((await call(handler, '/api/data?route=entities')).status, 400);
  assert.strictEqual((await call(handler, '/api/data?route=rankings&key=../../x')).status, 400);
  assert.strictEqual((await call(handler, '/api/data?route=rankings&key=a&week=bad')).status, 400);
});

test('with a key it calls GenRank with Bearer auth, caches, and maps 429', async () => {
  process.env.GENRANK_API_KEY = 'grk_test_placeholder';
  const calls = [];
  const realFetch = global.fetch;
  global.fetch = async (url, opts) => {
    calls.push({ url, auth: opts.headers.Authorization });
    if (String(url).includes('/quota-cat/')) {
      return { ok: false, status: 429, headers: new Map([['retry-after', '60']]), json: async () => ({ code: 'QUOTA_EXCEEDED', error: 'x' }) };
    }
    return { ok: true, status: 200, headers: new Map(), json: async () => ({ week_start: '2026-12-13', rankings: [{ id: 'a', name: 'A', rank: 1, score: 1, previous_rank: null }] }) };
  };
  try {
    const handler = require('../api/data');
    const a = await call(handler, '/api/data?route=rankings&key=live-cat');
    const b = await call(handler, '/api/data?route=rankings&key=live-cat');
    assert.strictEqual(a.body.sample, false);
    assert.strictEqual(b.body.data.rows[0].name, 'A');
    assert.strictEqual(calls.length, 1, 'second call served from cache');
    assert.match(calls[0].url, /^https:\/\/www\.genrank\.com\/api\/v2\/categories\/live-cat\/rankings\?language=ko/);
    assert.strictEqual(calls[0].auth, 'Bearer grk_test_placeholder');
    assert.match(a.headers['cache-control'], /s-maxage=21600/);
    const q = await call(handler, '/api/data?route=rankings&key=quota-cat');
    assert.strictEqual(q.status, 429);
    assert.match(q.body.error, /자정/);
    assert.ok(!JSON.stringify(q.body).includes('grk_'), 'key never echoed');
  } finally {
    global.fetch = realFetch;
    delete process.env.GENRANK_API_KEY;
  }
});

test('node server serves the page and blocks path traversal', async () => {
  delete process.env.GENRANK_API_KEY;
  const { spawn } = require('node:child_process');
  const path = require('node:path');
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT: '4391' } });
  try {
    await new Promise((resolve) => child.stdout.once('data', resolve));
    const page = await fetch('http://127.0.0.1:4391/');
    assert.strictEqual(page.status, 200);
    assert.match(await page.text(), /AI 추천 차트/);
    assert.match(page.headers.get('content-security-policy'), /default-src 'self'/);
    const api = await (await fetch('http://127.0.0.1:4391/api/data?route=categories')).json();
    assert.strictEqual(api.sample, true);
    const raw = await new Promise((resolve) => require('node:http').get({ host: '127.0.0.1', port: 4391, path: '/..%2fpackage.json' }, (r) => { r.resume(); resolve(r.statusCode); }));
    assert.strictEqual(raw, 403, 'files outside public/ are refused');
    assert.strictEqual((await fetch('http://127.0.0.1:4391/healthz')).status, 200);
  } finally {
    child.kill();
  }
});
