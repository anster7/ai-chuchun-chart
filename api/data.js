'use strict';
/**
 * GET /api/data?route=categories
 * GET /api/data?route=rankings&key=<category key>[&week=YYYY-MM-DD]
 * GET /api/data?route=matrix&key=<category key>
 *
 * Only these three read-only routes are passed to GenRank, so the function
 * cannot be used as an open proxy. Without GENRANK_API_KEY it answers with
 * placeholder sample data marked sample: true.
 */
const genrank = require('../lib/genrank');
const demo = require('../lib/demo');
const { isCategoryKey, isWeek, buildChart, buildMatrix, buildCategoryList } = require('../lib/core');

function shape(route, data) {
  if (route === 'categories') return { categories: buildCategoryList(data) };
  if (route === 'rankings') return buildChart(data);
  return buildMatrix(data);
}

function send(res, status, body, cacheSeconds) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cacheSeconds
    ? `public, max-age=300, s-maxage=${cacheSeconds}, stale-while-revalidate=86400`
    : 'no-store');
  res.end(JSON.stringify(body));
}

async function handler(req, res) {
  if (req.method !== 'GET') return send(res, 405, { error: 'GET만 받아요.', code: 'METHOD' });
  const q = new URL(req.url, 'http://local').searchParams;
  const route = q.get('route');
  const key = q.get('key');
  const week = q.get('week');

  if (!['categories', 'rankings', 'matrix'].includes(route)) return send(res, 400, { error: '알 수 없는 요청이에요.', code: 'BAD_ROUTE' });
  if (route !== 'categories' && !isCategoryKey(key)) return send(res, 400, { error: '카테고리 키가 올바르지 않아요.', code: 'BAD_KEY' });
  if (week && !isWeek(week)) return send(res, 400, { error: '주(week)는 YYYY-MM-DD로 보내 주세요.', code: 'BAD_WEEK' });

  if (!genrank.hasKey()) {
    const data = route === 'categories' ? demo.categories() : route === 'rankings' ? demo.rankings(key) : demo.matrix(key);
    return send(res, 200, { sample: true, data: shape(route, data) }, 0);
  }

  try {
    let out;
    if (route === 'categories') out = await genrank.get('/categories', { limit: 1000 }, 24 * genrank.HOUR);
    else if (route === 'rankings') out = await genrank.get(`/categories/${key}/rankings`, { limit: 30, week: week || undefined });
    else out = await genrank.get(`/categories/${key}/matrix`, { limit: 10 });
    return send(res, 200, { sample: false, stale: Boolean(out.stale), data: shape(route, out.data) }, route === 'categories' ? 86400 : 21600);
  } catch (err) {
    if (err.retryAfter) res.setHeader('Retry-After', String(err.retryAfter));
    return send(res, err.status || 502, { error: err.message, code: err.code || 'ERROR' });
  }
}

module.exports = handler;
