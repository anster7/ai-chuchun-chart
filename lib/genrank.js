'use strict';
/**
 * Server-side GenRank.com API v2 client.
 * The key is read from the GENRANK_API_KEY environment variable and never
 * reaches the browser. Answers are cached in memory, and the API route also
 * asks Vercel's CDN to cache them, so a site key's small quota
 * (10/min, 100/day, 1,000/month) covers many visitors.
 * Docs: https://www.genrank.com/api/v2/docs.md
 */

const BASE = 'https://www.genrank.com/api/v2';
const TIMEOUT_MS = 8000;
const cache = new Map(); // url -> { data, expiresAt }
const HOUR = 60 * 60 * 1000;

class ApiError extends Error {
  constructor(message, status, code, retryAfter) {
    super(message);
    this.status = status || 502;
    this.code = code || 'UPSTREAM_ERROR';
    this.retryAfter = retryAfter || null;
  }
}

function hasKey() { return Boolean((process.env.GENRANK_API_KEY || '').trim()); }

function url(path, params) {
  const u = new URL(BASE + path);
  for (const [k, v] of Object.entries(params || {})) {
    if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, String(v));
  }
  return u.toString();
}

async function get(path, params, ttlMs = 6 * HOUR) {
  const target = url(path, { language: 'ko', ...params });
  const hit = cache.get(target);
  if (hit && hit.expiresAt > Date.now()) return { data: hit.data, cached: true };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch(target, {
      headers: { Authorization: `Bearer ${process.env.GENRANK_API_KEY.trim()}`, Accept: 'application/json' },
      signal: ctrl.signal,
    });
  } catch (err) {
    if (hit) return { data: hit.data, cached: true, stale: true };
    throw new ApiError('GenRank에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.', 504, 'UPSTREAM_TIMEOUT');
  } finally {
    clearTimeout(timer);
  }

  let body = null;
  try { body = await res.json(); } catch (_) { body = null; }
  if (!res.ok) {
    if (hit) return { data: hit.data, cached: true, stale: true };
    const code = body && body.code;
    const retry = Number(res.headers.get('retry-after')) || null;
    if (res.status === 401 || res.status === 403) throw new ApiError('서버의 GenRank API 키 설정을 확인해 주세요.', 502, 'KEY_REJECTED');
    if (res.status === 404 || res.status === 410) throw new ApiError('GenRank에 없는 카테고리예요.', 404, code || 'NOT_FOUND');
    if (res.status === 429) {
      throw new ApiError(code === 'QUOTA_EXCEEDED'
        ? '오늘 쓸 수 있는 GenRank 조회 횟수를 다 썼어요. 한국 시간 자정에 다시 채워집니다.'
        : '요청이 잠시 몰렸어요. 조금 뒤 다시 시도해 주세요.', 429, code || 'RATE_LIMITED', retry);
    }
    throw new ApiError((body && body.error) || `GenRank 오류 (${res.status})`, 502, code || 'UPSTREAM_ERROR');
  }
  cache.set(target, { data: body, expiresAt: Date.now() + ttlMs });
  if (cache.size > 300) cache.delete(cache.keys().next().value);
  return { data: body, cached: false, stale: res.headers.get('x-genrank-stale') != null };
}

module.exports = { get, hasKey, ApiError, HOUR };
