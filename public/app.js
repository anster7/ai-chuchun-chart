'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  const state = { categories: [], current: null, chart: null, matrix: null, quizScore: 0, quizTotal: 0, quizDone: false };

  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'class') n.className = v; else if (k === 'style') n.style.cssText = v; else if (k === 'text') n.textContent = v; else n.setAttribute(k, v);
    }
    for (const k of kids) if (k != null) n.append(k);
    return n;
  }

  async function api(params) {
    const res = await fetch('/api/data?' + new URLSearchParams(params));
    const body = await res.json().catch(() => ({ error: '응답을 읽지 못했어요.' }));
    if (!res.ok) throw new Error(body.error || '데이터를 불러오지 못했어요.');
    $('sample-badge').hidden = !body.sample;
    return body;
  }

  function notice(msg) { $('notice').textContent = msg || ''; $('notice').hidden = !msg; }

  function weekText(start) {
    if (!start) return '';
    const [y, m, d] = start.split('-').map(Number);
    const sat = new Date(Date.UTC(y, m - 1, d + 6));
    return `${m}.${d}(일) ~ ${sat.getUTCMonth() + 1}.${sat.getUTCDate()}(토) 측정분`;
  }
  const pct = (v) => (v == null ? '–' : Math.round(v * 100) + '%');

  function renderChips() {
    const box = $('chips'); box.textContent = '';
    for (const c of state.categories.slice(0, 10)) {
      const b = el('button', { type: 'button', 'aria-pressed': String(state.current === c.key), text: c.name });
      b.addEventListener('click', () => load(c.key));
      box.append(b);
    }
    const list = $('cat-list'); list.textContent = '';
    for (const c of state.categories) list.append(el('option', { value: c.name }));
  }

  function renderChart() {
    const c = state.chart;
    $('cat-title').textContent = (c.category && (c.category.name_ko || c.category.name_en)) || '카테고리';
    $('week').textContent = weekText(c.weekStart);
    const top = c.rows[0];
    const hl = $('highlights'); hl.textContent = '';
    const card = (k, v) => el('div', { class: 'card' }, el('div', { class: 'k', text: k }), el('div', { class: 'v', text: v }));
    if (top) hl.append(card('이번 주 AI 추천 1위', top.name));
    if (c.hotRiser) hl.append(card('가장 많이 오른 브랜드', `${c.hotRiser.name} ${c.hotRiser.move.label}`));
    hl.append(card('새로 들어온 브랜드', `${c.newEntries}곳`));
    hl.append(card('순위에 오른 브랜드', `${c.total}곳`));

    const max = Math.max(...c.rows.map((r) => r.score || 0), 1);
    const ol = $('chart'); ol.textContent = '';
    for (const r of c.rows) {
      const bar = el('div', { class: 'bar' }, el('i', { style: `width:${Math.max(2, ((r.score || 0) / max) * 100)}%` }));
      ol.append(el('li', {},
        el('span', { class: 'rank', text: String(r.rank) }),
        el('span', { class: `move ${r.move.dir}`, text: r.move.label, title: r.move.dir === 'new' ? '이번 주 새로 진입' : '지난주 대비' }),
        el('div', {}, el('div', { class: 'name', text: r.name }), bar),
        el('span', { class: 'score', text: r.score == null ? '' : r.score.toLocaleString('ko-KR') + '점' })));
    }
  }

  function renderMatrix() {
    const m = state.matrix; const t = $('matrix'); t.textContent = '';
    if (!m || !m.rows.length) { t.append(el('tr', {}, el('td', { text: '이 카테고리는 AI별 표가 아직 없어요.' }))); return; }
    $('window').textContent = m.window ? `최근 4주(${m.window.from_week} ~ ${m.window.to_week} 주) 답변 기준` : '';
    const favs = $('favs'); favs.textContent = '';
    for (const f of m.favourites) {
      if (!f.top) continue;
      favs.append(el('div', { class: 'card' }, el('div', { class: 'k', text: `${f.surface}가 가장 자주 말한 곳` }), el('div', { class: 'v', text: `${f.top.name} ${pct(f.top.rate)}` })));
    }
    const head = el('tr', {}, el('th', { text: '브랜드' }));
    for (const s of m.surfaces) head.append(el('th', { class: s.role === 'observed' ? 'observed' : '', text: s.name, title: s.role === 'observed' ? '점수에는 넣지 않고 관찰만 하는 AI' : '' }));
    head.append(el('th', { text: '전체' }));
    t.append(head);
    for (const r of m.rows) {
      const tr = el('tr', {}, el('td', { text: `${r.rank ?? '-'}. ${r.name}` }));
      for (const v of r.rates) {
        const td = el('td', { text: pct(v) });
        if (v != null) td.style.background = `rgba(139,92,246,${(0.08 + v * 0.6).toFixed(2)})`;
        tr.append(td);
      }
      tr.append(el('td', { text: pct(r.overall) }));
      t.append(tr);
    }
  }

  function renderQuiz() {
    const c = state.chart; const box = $('quiz-choices'); box.textContent = ''; $('quiz-result').textContent = '';
    state.quizDone = false;
    const name = (c.category && c.category.name_ko) || '이 카테고리';
    $('quiz-q').textContent = `이번 주 AI가 '${name}'에서 가장 많이 추천한 곳은?`;
    const rows = c.rows.slice(0, 12);
    if (rows.length < 4) { box.append(el('p', { class: 'muted', text: '브랜드가 적어서 문제를 낼 수 없어요.' })); return; }
    const pool = rows.slice(1); const pick = [rows[0]];
    while (pick.length < 4) pick.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    pick.sort(() => Math.random() - 0.5);
    for (const r of pick) {
      const b = el('button', { type: 'button', text: r.name });
      b.addEventListener('click', () => {
        if (state.quizDone) return; state.quizDone = true; state.quizTotal++;
        const right = r.rank === 1; if (right) state.quizScore++;
        for (const btn of box.querySelectorAll('button')) {
          const row = pick.find((p) => p.name === btn.textContent);
          if (row && row.rank === 1) btn.classList.add('right');
          if (btn === b && !right) btn.classList.add('wrong');
          btn.textContent = `${row.name} · ${row.rank}위`;
        }
        $('quiz-result').textContent = right ? '정답이에요! AI도 같은 생각이었네요.' : `아쉬워요. AI 추천 1위는 ${rows[0].name}였어요.`;
        $('quiz-score').textContent = state.quizScore; $('quiz-total').textContent = state.quizTotal;
      });
      box.append(b);
    }
  }

  async function load(key) {
    state.current = key; renderChips(); notice('');
    $('cat-title').textContent = '불러오는 중…';
    try {
      const ranking = await api({ route: 'rankings', key });
      state.chart = ranking.data;
      if (ranking.stale) notice('GenRank가 잠시 느려서 가장 최근에 계산된 순위를 보여 드려요.');
      renderChart(); renderQuiz();
      state.matrix = null; renderMatrix();
      api({ route: 'matrix', key }).then((m) => { state.matrix = m.data; renderMatrix(); }).catch(() => renderMatrix());
      history.replaceState(null, '', '?c=' + encodeURIComponent(key));
    } catch (err) {
      $('cat-title').textContent = '순위를 불러오지 못했어요';
      notice(err.message);
    }
  }

  function randomKey() {
    const pool = state.categories.filter((c) => c.key !== state.current).slice(0, 60);
    return pool.length ? pool[Math.floor(Math.random() * pool.length)].key : state.current;
  }

  for (const tab of document.querySelectorAll('[data-tab]')) {
    tab.addEventListener('click', () => {
      for (const t of document.querySelectorAll('[data-tab]')) {
        const on = t === tab; t.setAttribute('aria-selected', String(on)); $('tab-' + t.dataset.tab).hidden = !on;
      }
    });
  }
  $('cat-search').addEventListener('change', (e) => {
    const v = e.target.value.trim();
    const hit = state.categories.find((c) => c.name === v) || state.categories.find((c) => c.name.includes(v));
    if (hit) { load(hit.key); e.target.value = ''; } else notice('그 이름의 카테고리를 찾지 못했어요. 다른 말로 찾아 보세요.');
  });
  $('cat-random').addEventListener('click', () => load(randomKey()));
  $('quiz-next').addEventListener('click', () => load(randomKey()));

  (async () => {
    try {
      const cats = await api({ route: 'categories' });
      state.categories = cats.data.categories || [];
      const want = new URLSearchParams(location.search).get('c');
      const first = state.categories.find((c) => c.key === want) || state.categories[0];
      renderChips();
      if (first) load(first.key); else $('cat-title').textContent = '카테고리가 없어요';
    } catch (err) {
      $('cat-title').textContent = '카테고리를 불러오지 못했어요';
      notice(err.message);
    }
  })();
})();
