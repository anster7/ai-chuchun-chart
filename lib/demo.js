'use strict';
/**
 * Sample answers shaped like GenRank API v2, used only when no
 * GENRANK_API_KEY is set, so the page can be opened and tested without a key.
 * Brand names are placeholders on purpose: this is NOT GenRank.com data,
 * and the page shows a "예시 데이터" badge whenever it is used.
 */
const CATEGORY = { key: 'sample-coffee', name_ko: '예시: 커피 전문점', name_en: 'Sample: Coffee shops', level: 2, geo_mode: 'country' };
const NAMES = ['브랜드 가', '브랜드 나', '브랜드 다', '브랜드 라', '브랜드 마', '브랜드 바', '브랜드 사', '브랜드 아', '브랜드 자', '브랜드 차'];
const PREV = [2, 1, 3, 6, 4, null, 5, 9, 8, null];
const SURFACES = [
  { model_id: 'sample/a', name: 'AI 서비스 A', role: 'scored', weight: 0.3 },
  { model_id: 'sample/b', name: 'AI 서비스 B', role: 'scored', weight: 0.25 },
  { model_id: 'sample/c', name: 'AI 서비스 C', role: 'scored', weight: 0.25 },
  { model_id: 'sample/d', name: 'AI 서비스 D', role: 'observed', weight: 0 },
];

function categories() {
  return {
    meta: { sample: true }, total: 2,
    categories: [
      { ...CATEGORY, parent_key: null, questions: 40, regional_questions: 0, brands: 10, leaders: [{ id: 's-1', slug: 's-1', name: NAMES[0], score: 900 }] },
      { key: 'sample-burger', name_ko: '예시: 햄버거', name_en: 'Sample: Burgers', level: 2, geo_mode: 'country', parent_key: null, questions: 30, regional_questions: 0, brands: 10, leaders: [{ id: 's-1', slug: 's-1', name: NAMES[0], score: 900 }] },
    ],
  };
}

function rankings(key) {
  return {
    meta: { sample: true },
    category: { ...CATEGORY, key, name_ko: key === 'sample-burger' ? '예시: 햄버거' : CATEGORY.name_ko },
    week_start: '2026-12-13', previous_week: '2026-12-06', methodology_version: 'sample', total: NAMES.length, offset: 0,
    rankings: NAMES.map((name, i) => ({ id: `s-${i + 1}`, slug: `s-${i + 1}`, name, rank: i + 1, score: 900 - i * 70, previous_rank: PREV[i] })),
  };
}

function matrix(key) {
  return {
    meta: { sample: true },
    category: { ...CATEGORY, key },
    window: { from_week: '2026-11-22', to_week: '2026-12-13' },
    surfaces: SURFACES,
    rows: NAMES.slice(0, 8).map((name, i) => ({
      id: `s-${i + 1}`, slug: `s-${i + 1}`, name, rank: i + 1, pinned: false,
      cells: SURFACES.map((s, j) => ({ model_id: s.model_id, trials: 20, mentions: Math.max(0, 18 - i * 2 - ((i + j) % 3)) })),
      total: { trials: 80, mentions: Math.max(0, 72 - i * 8 - 3) },
    })),
  };
}

module.exports = { categories, rankings, matrix };
