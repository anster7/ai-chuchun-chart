'use strict';
/**
 * Pure helpers: turn GenRank API v2 answers into what the page draws.
 * No network here, so every function is unit-testable.
 */

const KEY_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;
const WEEK_RE = /^\d{4}-\d{2}-\d{2}$/;

function isCategoryKey(value) { return typeof value === 'string' && KEY_RE.test(value); }
function isWeek(value) { return typeof value === 'string' && WEEK_RE.test(value); }

/** Rank movement against the previous week, like a music chart. */
function movement(rank, previousRank) {
  if (rank == null) return { dir: 'none', amount: 0, label: '-' };
  if (previousRank == null) return { dir: 'new', amount: 0, label: 'NEW' };
  if (rank < previousRank) return { dir: 'up', amount: previousRank - rank, label: `▲${previousRank - rank}` };
  if (rank > previousRank) return { dir: 'down', amount: rank - previousRank, label: `▼${rank - previousRank}` };
  return { dir: 'same', amount: 0, label: '–' };
}

/** Chart rows from GET /categories/{key}/rankings. */
function buildChart(resp) {
  const rows = Array.isArray(resp && resp.rankings) ? resp.rankings : [];
  const chart = rows.map((r) => ({
    id: r.id, slug: r.slug, name: r.name, rank: r.rank,
    score: typeof r.score === 'number' ? Math.round(r.score * 10) / 10 : null,
    move: movement(r.rank, r.previous_rank),
  }));
  const best = chart.filter((r) => r.move.dir === 'up').sort((a, b) => b.move.amount - a.move.amount)[0] || null;
  return {
    category: resp && resp.category ? resp.category : null,
    weekStart: (resp && resp.week_start) || null,
    previousWeek: (resp && resp.previous_week) || null,
    methodology: (resp && resp.methodology_version) || null,
    total: (resp && resp.total) || chart.length,
    rows: chart,
    hotRiser: best,
    newEntries: chart.filter((r) => r.move.dir === 'new').length,
  };
}

/** Share of answers (0..1, 3 decimals) or null when nothing was asked. */
function rate(mentions, trials) {
  if (!trials || trials <= 0) return null;
  return Math.round((mentions / trials) * 1000) / 1000;
}

/** Per-AI recommendation rates from GET /categories/{key}/matrix. */
function buildMatrix(resp) {
  const surfaces = Array.isArray(resp && resp.surfaces) ? resp.surfaces : [];
  const rows = (Array.isArray(resp && resp.rows) ? resp.rows : []).map((row) => {
    const byModel = new Map((row.cells || []).map((c) => [c.model_id, c]));
    return {
      id: row.id, name: row.name, rank: row.rank,
      rates: surfaces.map((s) => {
        const c = byModel.get(s.model_id);
        return c ? rate(c.mentions, c.trials) : null;
      }),
      overall: row.total ? rate(row.total.mentions, row.total.trials) : null,
    };
  });
  // Which brand each AI recommends most often.
  const favourites = surfaces.map((s, i) => {
    let top = null;
    for (const row of rows) {
      const v = row.rates[i];
      if (v != null && (!top || v > top.rate)) top = { name: row.name, rate: v };
    }
    return { surface: s.name, role: s.role, top };
  });
  return {
    window: (resp && resp.window) || null,
    surfaces: surfaces.map((s) => ({ name: s.name, role: s.role })),
    rows,
    favourites,
  };
}

/** Small deterministic PRNG so a quiz is the same for a given seed. */
function seeded(seed) {
  let s = (Number(seed) >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/**
 * Quiz: "Which brand do AIs recommend most in this category?"
 * Four choices: the real #1 plus three others from the chart, shuffled.
 */
function buildQuiz(chart, seed) {
  const rows = (chart && chart.rows) || [];
  if (rows.length < 4) return null;
  const answer = rows[0];
  const rand = seeded(seed);
  const pool = rows.slice(1, Math.min(rows.length, 15));
  const others = [];
  while (others.length < 3 && pool.length) others.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  const choices = [answer, ...others];
  for (let i = choices.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [choices[i], choices[j]] = [choices[j], choices[i]];
  }
  return { answerId: answer.id, choices: choices.map((c) => ({ id: c.id, name: c.name, rank: c.rank })) };
}

/** Compact category list from GET /categories, biggest first. */
function buildCategoryList(resp, limit = 400) {
  const list = Array.isArray(resp && resp.categories) ? resp.categories : [];
  return list
    // Rankings are national only. GenRank marks national categories with
    // geo_mode null (or 'country'); city and metro ones are left out.
    .filter((c) => isCategoryKey(c.key)
      && (c.brands == null || c.brands >= 4)
      && (c.geo_mode == null || c.geo_mode === 'country')
      // Level 1 ("제품", "서비스") is too broad to read as a chart.
      && (c.level == null || c.level >= 2))
    .map((c) => ({
      key: c.key, name: c.name_ko || c.name_en || c.key, level: c.level,
      parent: c.parent_key || null, brands: c.brands || 0, questions: c.questions || 0,
      leader: c.leaders && c.leaders[0] ? c.leaders[0].name : null,
    }))
    .sort((a, b) => b.questions - a.questions || b.brands - a.brands)
    .slice(0, limit);
}

module.exports = { isCategoryKey, isWeek, movement, buildChart, rate, buildMatrix, buildQuiz, buildCategoryList, seeded };
