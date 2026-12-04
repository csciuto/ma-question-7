// Fills in the numbers in the text and draws each scatter plot with d3. The arithmetic lives in q7.js.
(function () {
  const A = analyze(TOWNS, AGES, EDU);
  const NAMES = TOWNS.map((t) => t.town);
  let town = readTown(location.search, NAMES);   // the one town highlighted on every chart, or null
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

  // the numbers in the text: data-v is a path into the analysis, data-fmt a format
  document.querySelectorAll('[data-v]').forEach((el) => {
    const v = el.dataset.v.split('.').reduce((o, k) => (o == null ? o : o[k]), A);
    el.textContent = v == null || Number.isNaN(v) ? '—' : FMT[el.dataset.fmt || 'int'](v);
  });

  const CFG = {
    q7_margin: { label: 'Q7 margin (points)' },
    healey_margin: { label: 'Healey margin (points)', fmt: (v) => sign(v) + Math.abs(Math.round(v)), vline: 0 },
    owner_pct: { label: 'Owner-occupied households', fmt: (v) => Math.round(v) + '%' },
    median_income: { label: 'Median household income (log scale)', log: true, ticks: [50000, 75000, 100000, 150000, 250000], fmt: (v) => '$' + Math.round(v / 1000) + 'K' },
    density: { label: 'People per square mile (log scale)', log: true, ticks: [30, 100, 300, 1000, 3000, 10000], fmt: (v) => Math.round(v).toLocaleString('en-US') },
    miles_to_boston: { label: 'Miles from the State House', fmt: (v) => String(Math.round(v)) },
    median_age: { label: 'Median age', fmt: (v) => String(Math.round(v)) },
    pct_25_34: { label: 'Residents aged 25–34', fmt: (v) => Math.round(v) + '%' },
    pct_ba: { label: 'Adults 25+ with a BA or higher', fmt: (v) => Math.round(v) + '%' },
  };
  const short = (key) => CFG[key].label.replace(/ \(.*\)/, '');
  const pts = (v) => sign(v) + Math.abs(v).toFixed(1);

  function tipper(el) {
    const tip = document.createElement('div');
    tip.className = 'tip';
    tip.hidden = true;
    el.appendChild(tip);
    return {
      show(ev, title, lines) {
        const b = document.createElement('b');
        b.textContent = title;
        tip.replaceChildren(b, ...lines.map((t) => { const s = document.createElement('span'); s.textContent = t; return s; }));
        tip.hidden = false;
        const box = el.getBoundingClientRect(), px = ev.clientX - box.left, py = ev.clientY - box.top;
        tip.style.left = Math.min(Math.max(0, px + 12), box.width - tip.offsetWidth) + 'px';
        tip.style.top = Math.max(0, py - tip.offsetHeight - 10) + 'px';
      },
      hide() { tip.hidden = true; },
    };
  }

  // The picked town on one chart: a ring around its dot and its name beside it, on whichever side has room.
  function markTown(svg, rows, x, y, r, W, H, small) {
    const t = rows.find((d) => d.town === town);
    if (!t) return;
    const cx = x(t), cy = y(t), rad = r(t) + 3;
    svg.append('circle').attr('class', 'mark').attr('cx', cx).attr('cy', cy).attr('r', rad);
    const label = svg.append('text').attr('class', 'mark-label').attr('y', cy + 4).text(t.town);
    const w = label.node().getComputedTextLength(), right = cx + rad + 4 + w <= W;
    label.attr('x', right ? cx + rad + 4 : cx - rad - 4).attr('text-anchor', right ? 'start' : 'end');
    if (small && cy < 14) label.attr('y', cy + rad + 11);
  }
  // Clicking a dot picks its town (clicking the picked town again clears it). On a touch screen the first tap shows the
  // town's numbers and a second tap on the same dot picks it, since picking redraws the charts.
  let lastPointer = 'mouse', lastTap = null;
  document.addEventListener('pointerdown', (e) => { lastPointer = e.pointerType; }, true);
  const pick = (name) => {
    if (lastPointer !== 'mouse' && lastTap !== name) { lastTap = name; return; }
    lastTap = null;
    setTown(town === name ? null : name);
  };
  const pickHint = (name, kind) => (name === town ? (kind === 'mouse' ? 'Click to clear' : 'Tap again to clear')
    : kind === 'mouse' ? 'Click to find it on every chart' : 'Tap again to find it on every chart');

  function draw(el) {
    const key = el.dataset.x, c = CFG[key], yKey = el.dataset.y || 'q7_margin', onQ7 = yKey === 'q7_margin';
    const rows = A.towns.filter((t) => t[key] != null && t[yKey] != null).sort((a, b) => b.q7_votes - a.q7_votes);
    el.replaceChildren();
    const W = Math.max(280, el.clientWidth || 600);
    const H = Math.round(Math.max(260, Math.min(380, W * 0.6)));
    const yc = onQ7 ? { label: CFG.q7_margin.label, fmt: (v) => sign(v) + Math.abs(v) } : CFG[yKey];
    const m = { t: 28, r: 16, b: 44, l: onQ7 ? 44 : 58 };   // the y title sits in the top margin, clear of the dots
    // a log scale's nice() would round out to powers of ten, far past the data, so pad it a little instead
    const scale = (cfg, k, range) => {
      const ext = d3.extent(rows, (r) => r[k]);
      return cfg.log ? d3.scaleLog().domain([ext[0] / 1.1, ext[1] * 1.1]).range(range) : d3.scaleLinear().domain(ext).nice().range(range);
    };
    const xs = scale(c, key, [m.l, W - m.r]);
    const ys = onQ7 ? d3.scaleLinear().domain([-55, 55]).nice().range([H - m.b, m.t]) : scale(yc, yKey, [H - m.b, m.t]);
    const yTicks = yc.ticks ? yc.ticks.filter((t) => t >= ys.domain()[0] && t <= ys.domain()[1]) : ys.ticks(6);
    const rs = d3.scaleSqrt().domain([0, d3.max(rows, (r) => r.q7_votes)]).range([0, W < 500 ? 13 : 18]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img')
      .attr('aria-label', `Scatter plot of Massachusetts towns: ${CFG[yKey].label.toLowerCase()} against ${c.label.toLowerCase()}, colored by the Q7 result`);

    svg.append('g').selectAll('line').data(yTicks).join('line')
      .attr('x1', m.l).attr('x2', W - m.r).attr('y1', ys).attr('y2', ys)
      .style('stroke', (v) => (v === 0 && onQ7 ? 'var(--ref)' : 'var(--grid)'));
    // reference lines (zero, and the overlap chart's splits) are solid, so the dotted median voter is the only broken line
    const vref = (x) => svg.append('line').attr('class', 'ref').attr('x1', xs(x)).attr('x2', xs(x)).attr('y1', m.t).attr('y2', H - m.b).style('stroke', 'var(--ref)');
    if (el.dataset.xline) vref(+el.dataset.xline);
    if (el.dataset.yline) svg.append('line').attr('class', 'ref').attr('x1', m.l).attr('x2', W - m.r).attr('y1', ys(+el.dataset.yline)).attr('y2', ys(+el.dataset.yline)).style('stroke', 'var(--ref)');
    if (c.vline != null && onQ7) vref(c.vline);

    const xAxis = d3.axisBottom(xs).tickSizeOuter(0).tickFormat(c.fmt);
    if (c.ticks) xAxis.tickValues(c.ticks.filter((t, i) => t >= xs.domain()[0] && t <= xs.domain()[1] && (W >= 500 || i % 2 === 0)));
    else xAxis.ticks(W < 500 ? 5 : 8);
    svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(xAxis);
    svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(ys).tickValues(yTicks).tickSizeOuter(0).tickFormat(yc.fmt));
    svg.append('text').attr('class', 'axt').attr('x', (m.l + W - m.r) / 2).attr('y', H - 6).attr('text-anchor', 'middle').text(c.label);
    svg.append('text').attr('class', 'axt').attr('x', 0).attr('y', 12).text(yc.label);

    // the density chart also marks the statewide average, as the CommonWealth Beacon's does
    if (key === 'density' && onQ7) {
      const sx = xs(A.statewide.density);
      svg.append('line').attr('class', 'ref statewide').attr('x1', sx).attr('x2', sx).attr('y1', m.t).attr('y2', H - m.b).style('stroke', 'var(--ref)');
      svg.append('text').attr('class', 'axt').attr('x', sx - 5).attr('y', m.t + 12).attr('text-anchor', 'end').text('Statewide: ' + c.fmt(A.statewide.density));
    }

    // the median voter: half of Q7 voters live in towns on either side
    const med = onQ7 ? A.medians[key] : null;
    if (med) {
      const mx = xs(med.value);
      // label on the roomier side, but never across the statewide line (density chart)
      const sx = key === 'density' ? xs(A.statewide.density) : null;
      const right = sx != null && sx < mx ? true : sx != null && sx > mx ? false : mx < (m.l + W - m.r) / 2;
      svg.append('line').attr('class', 'median').attr('x1', mx).attr('x2', mx).attr('y1', m.t).attr('y2', H - m.b)
        .style('stroke', 'var(--fg)').style('stroke-dasharray', '2 3').style('stroke-width', 1.2);
      svg.append('text').attr('class', 'axt').attr('x', mx + (right ? 5 : -5)).attr('y', H - m.b - 8).attr('text-anchor', right ? 'start' : 'end')
        .text('Median voter: ' + c.fmt(med.value));
    }

    const tip = tipper(el);
    const yes = css('--yes'), no = css('--no');
    const townLines = (r) => ['Q7 ' + pts(r.q7_margin) + ' pts', `${short(key)}: ${c.fmt(r[key])}`,
      ...(!onQ7 && yKey !== 'healey_margin' ? [`${short(yKey)}: ${yc.fmt(r[yKey])}`] : []),
      ...(key !== 'healey_margin' ? ['Healey ' + pts(r.healey_margin)] : [])];
    svg.append('g').selectAll('circle').data(rows).join('circle')
      .attr('class', (r) => (r.town === town ? 'dot picked' : 'dot'))
      .attr('cx', (r) => xs(r[key])).attr('cy', (r) => ys(r[yKey])).attr('r', (r) => Math.max(2.4, rs(r.q7_votes)))
      .style('fill', (r) => (r.q7_margin > 0 ? yes : no)).style('fill-opacity', 0.78).style('stroke', 'var(--bg)').style('stroke-width', 0.7)
      .on('pointerenter pointermove', (ev, r) => tip.show(ev, r.town, [...townLines(r), pickHint(r.town, ev.pointerType)]))
      .on('pointerleave', (ev) => { if (ev.pointerType === 'mouse') tip.hide(); })
      .on('click', (ev, r) => pick(r.town));

    // the equal-voter groups, joined by a gray line
    const groups = onQ7 ? A.groups[key] : [];
    if (groups.length) {
      svg.append('path').datum(groups).attr('class', 'groups').attr('d', d3.line().x((g) => xs(g.x)).y((g) => ys(g.q7_margin)))
        .style('fill', 'none').style('stroke', 'var(--muted)').style('stroke-width', 1.5).style('stroke-opacity', 0.7).style('stroke-linejoin', 'round');
      svg.append('g').selectAll('circle').data(groups).join('circle').attr('class', 'group')
        .attr('cx', (g) => xs(g.x)).attr('cy', (g) => ys(g.q7_margin)).attr('r', 3.5)
        .style('fill', 'var(--muted)').style('stroke', 'var(--bg)').style('stroke-width', 1)
        .on('pointerenter pointermove', (ev, g) => tip.show(ev, `Group ${g.group} of 10 (${g.towns} towns)`, [
          'Combined Q7 ' + pts(g.q7_margin) + ' pts', `${short(key)}: ${c.fmt(g.x)}`, g.votes.toLocaleString('en-US') + ' votes']))
        .on('pointerleave', (ev) => { if (ev.pointerType === 'mouse') tip.hide(); });
    }
    markTown(svg, rows, (r) => xs(r[key]), (r) => ys(r[yKey]), (r) => Math.max(2.4, rs(r.q7_votes)), W - m.r, H, false);

    // The split by partisanship: the same chart in four slices of Healey's margin, each with its own r. It shows what
    // "holding partisanship constant" (partial r) means: the pattern among towns of similar partisanship.
    if (!('split' in el.dataset)) return;
    const label = document.createElement('p');
    label.className = 'split-label';
    label.textContent = 'Split by Healey margin';
    const grid = document.createElement('div');
    grid.className = 'split';
    el.append(label, grid);
    const cols = W > 640 ? 4 : 2, gap = 10, pw = Math.floor((W - gap * (cols - 1)) / cols), ph = Math.round(Math.max(130, Math.min(190, pw * 0.85)));
    const pm = { t: 6, r: 6, b: 22, l: 30 };
    const pxs = xs.copy().range([pm.l, pw - pm.r]), pys = ys.copy().range([ph - pm.b, pm.t]);
    const prs = d3.scaleSqrt().domain(rs.domain()).range([0, 8]);
    bands(A.towns, key).forEach((b) => {
      const cell = document.createElement('div');
      cell.className = 'panel';
      cell.dataset.band = b.key;
      const t = document.createElement('p');
      t.className = 'panel-title';
      const rr = document.createElement('b');
      rr.textContent = 'r = ' + FMT.r(b.r);
      const nm = document.createElement('span');
      nm.textContent = `${b.label} (${b.towns.length})`;
      t.append(nm, rr);   // two lines in every panel, so the panels line up
      cell.append(t);
      grid.append(cell);
      const ps = d3.select(cell).append('svg').attr('width', pw).attr('height', ph).attr('role', 'img')
        .attr('aria-label', `${b.label}, ${b.towns.length} towns: Q7 margin against ${c.label.toLowerCase()}, r = ${FMT.r(b.r)}`);
      ps.append('line').attr('x1', pm.l).attr('x2', pw - pm.r).attr('y1', pys(0)).attr('y2', pys(0)).style('stroke', 'var(--ref)');
      if (key === 'density') {   // the statewide average, as on the main chart (too small for its label)
        const sx = pxs(A.statewide.density);
        ps.append('line').attr('class', 'ref statewide').attr('x1', sx).attr('x2', sx).attr('y1', pm.t).attr('y2', ph - pm.b).style('stroke', 'var(--ref)');
      }
      const ax = d3.axisBottom(pxs).tickSizeOuter(0).tickFormat(c.fmt);
      if (c.ticks) ax.tickValues(c.ticks.filter((v, i) => v >= pxs.domain()[0] && v <= pxs.domain()[1] && i % 2 === 0));
      else ax.tickValues(d3.ticks(...pxs.domain(), pw < 220 ? 2 : 3));   // two or three labels, so they don't run together
      ps.append('g').attr('transform', `translate(0,${ph - pm.b})`).call(ax);
      ps.append('g').attr('transform', `translate(${pm.l},0)`).call(d3.axisLeft(pys).ticks(3).tickSizeOuter(0).tickFormat((v) => sign(v) + Math.abs(v)));
      ps.append('g').selectAll('circle').data(b.towns.slice().sort((x, y) => y.q7_votes - x.q7_votes)).join('circle')
        .attr('class', (r) => (r.town === town ? 'dot picked' : 'dot'))
        .attr('cx', (r) => pxs(r[key])).attr('cy', (r) => pys(r.q7_margin)).attr('r', (r) => Math.max(1.6, prs(r.q7_votes)))
        .style('fill', (r) => (r.q7_margin > 0 ? yes : no)).style('fill-opacity', 0.78).style('stroke', 'var(--bg)').style('stroke-width', 0.5)
        .on('pointerenter pointermove', (ev, r) => tip.show(ev, r.town, [...townLines(r), pickHint(r.town, ev.pointerType)]))
        .on('pointerleave', (ev) => { if (ev.pointerType === 'mouse') tip.hide(); })
        .on('click', (ev, r) => pick(r.town));
      markTown(ps, b.towns, (r) => pxs(r[key]), (r) => pys(r.q7_margin), (r) => Math.max(1.6, prs(r.q7_votes)), pw - pm.r, ph, true);
    });
  }

  // the correlation table: one row and column per measure, shaded by strength
  const MX_LABELS = { owner_pct: 'Owner %', healey_margin: 'Healey', pct_25_34: 'Age 25–34', median_age: 'Median age', median_income: 'Income',
    density: 'Density', miles_to_boston: 'Distance', pct_ba: 'BA or higher', q7_margin: 'Q7' };
  const mx = document.getElementById('matrix');
  const cell = (tag, text, scope) => { const c = document.createElement(tag); c.textContent = text; if (scope) c.scope = scope; return c; };
  const head = document.createElement('tr');
  head.append(cell('td', ''), ...MATRIX.map((k) => cell('th', MX_LABELS[k], 'col')));
  mx.tHead.replaceChildren(head);
  mx.tBodies[0].replaceChildren(...MATRIX.map((k) => {
    const tr = document.createElement('tr');
    tr.dataset.key = k;
    tr.append(cell('th', MX_LABELS[k], 'row'), ...MATRIX.map((j) => {
      if (j === k) return cell('td', '');
      const v = A.matrix[k][j], td = cell('td', FMT.r(v));
      td.style.background = `color-mix(in srgb, var(--fg) ${Math.round(Math.abs(v) * 38)}%, transparent)`;
      return td;
    }));
    return tr;
  }));

  // Sections: the link for the section on screen is marked current (and named in the phone bar); on a phone the
  // Sections button opens the list and picking a section closes it.
  const toc = document.getElementById('toc'), toggle = document.getElementById('toc-toggle'), now = document.getElementById('toc-now');
  const links = [...toc.querySelectorAll('a')];
  const setOpen = (open) => { toc.classList.toggle('open', open); toggle.setAttribute('aria-expanded', String(open)); };
  toggle.addEventListener('click', () => setOpen(!toc.classList.contains('open')));
  links.forEach((a) => a.addEventListener('click', () => setOpen(false)));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && toc.classList.contains('open')) { setOpen(false); toggle.focus(); } });
  const targets = links.map((a) => document.getElementById(a.hash.slice(1)));
  const mark = () => {
    // the current section is the last one whose top has passed a line a third of the way down the screen
    const line = window.innerHeight / 3;
    let cur = 0;
    targets.forEach((t, i) => { if (t.getBoundingClientRect().top <= line) cur = i; });
    links.forEach((a, i) => a.setAttribute('aria-current', String(i === cur)));
    now.textContent = cur ? links[cur].textContent : '';
  };
  window.addEventListener('scroll', mark, { passive: true });
  mark();

  const charts = [...document.querySelectorAll('.chart')];
  const render = () => charts.forEach(draw);

  // Find a town: type, pick from the list (arrows and Enter work), and it's highlighted on every chart. The pick shows
  // under the box with its Q7 margin and an × to clear it, and lives in the address.
  const input = document.getElementById('find-input'), list = document.getElementById('find-list');
  const picked = document.getElementById('picked'), pickedText = document.getElementById('picked-text');
  let matches = [], active = -1;
  const showList = (show) => { list.hidden = !show; input.setAttribute('aria-expanded', String(show)); };
  const drawList = () => {
    list.replaceChildren(...(matches.length ? matches.map((n, i) => {
      const li = document.createElement('li');
      li.id = 'find-opt-' + i;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === active));
      li.textContent = n;
      li.addEventListener('mousedown', (e) => { e.preventDefault(); choose(n); });   // before the input loses focus
      return li;
    }) : [Object.assign(document.createElement('li'), { className: 'none', textContent: 'No town by that name' })]));
    if (active >= 0) input.setAttribute('aria-activedescendant', 'find-opt-' + active); else input.removeAttribute('aria-activedescendant');
  };
  const choose = (n) => { input.value = ''; matches = []; active = -1; showList(false); setOpen(false); setTown(n); };
  input.addEventListener('input', () => {
    matches = matchTowns(input.value, NAMES);
    active = matches.length ? 0 : -1;
    if (!input.value.trim()) { showList(false); return; }
    drawList();
    showList(true);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!matches.length) return;
      e.preventDefault();
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length;
      drawList();
      showList(true);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (matches[active]) choose(matches[active]);
    } else if (e.key === 'Escape' && !list.hidden) {
      e.stopPropagation();
      showList(false);
    }
  });
  input.addEventListener('blur', () => showList(false));
  document.getElementById('picked-clear').addEventListener('click', () => setTown(null));

  function setTown(n) {
    town = n;
    history.replaceState(null, '', location.pathname + writeTown(location.search, town) + location.hash);
    document.getElementById('app').classList.toggle('has-town', !!town);
    picked.hidden = !town;
    if (town) {
      const t = A.towns.find((d) => d.town === town);
      pickedText.textContent = t ? `${town} · Q7 ${pts(t.q7_margin)}` : `${town} · not on the charts†`;
    }
    render();
  }
  setTown(town);

  // a tap anywhere but a dot hides the numbers
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' && !e.target.closest('.chart circle')) { lastTap = null; document.querySelectorAll('.chart .tip').forEach((t) => { t.hidden = true; }); }
  });
  let lastW = window.innerWidth;
  window.addEventListener('resize', () => { if (window.innerWidth !== lastW) { lastW = window.innerWidth; render(); } });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', render);
})();
