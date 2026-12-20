/* Shared sample data and helpers for the three mockups.
   Every dashboard figure is worked out from the deals below, so the dashboard
   and the pipeline always agree. Today is fixed at Sunday 20 December 2026. */
(function () {
  'use strict';

  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONFULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const DOWFULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  const M = (window.M = {});
  M.today = new Date(2026, 11, 20);
  const addDays = (n) => { const d = new Date(2026, 11, 20); d.setDate(d.getDate() + n); return d; };
  const parse = (s) => { const p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
  const dayDiff = (a, b) => Math.round((a - b) / 864e5);
  const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
  M.sum = sum;
  M.dayDiff = dayDiff;

  /* ---------- Formatting ---------- */
  const group = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  M.num = group;
  M.usd = (n) => 'USD ' + group(n);
  M.compact = (n) => (n >= 1e6 ? +(n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? +(n / 1e3).toFixed(1) + 'K' : String(n));
  M.date = (d) => d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear();
  M.dateShort = (d) => d.getDate() + ' ' + MON[d.getMonth()];
  M.dayShort = (d) => DOW[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()];
  M.longToday = DOWFULL[M.today.getDay()] + ' ' + M.today.getDate() + ' ' + MONFULL[M.today.getMonth()] + ' ' + M.today.getFullYear();
  const hm = (d) => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  M.when = (d) => {
    const n = dayDiff(new Date(d.getFullYear(), d.getMonth(), d.getDate()), M.today);
    if (n === 0) return 'Today, ' + hm(d);
    if (n === -1) return 'Yesterday, ' + hm(d);
    return d.getDate() + ' ' + MON[d.getMonth()] + ', ' + hm(d);
  };
  M.plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
  M.esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  /* ---------- Stages ---------- */
  // color: the brand color. head: a fill that can carry text (white on the three darker ones).
  M.stages = [
    { key: 'new', name: 'New', prob: 5, open: true, color: '#FFC145', tint: '#FFF5E1', head: '#FFC145', headInk: '#073B4C' },
    { key: 'qualified', name: 'Qualified', prob: 20, open: true, color: '#F78C6B', tint: '#FEEDE7', head: '#F78C6B', headInk: '#073B4C' },
    { key: 'proposal', name: 'Proposal', prob: 40, open: true, color: '#118AB2', tint: '#D9ECF3', head: '#107EA3', headInk: '#FFFFFF' },
    { key: 'negotiation', name: 'Negotiation', prob: 70, open: true, color: '#073B4C', tint: '#E1E7EA', head: '#073B4C', headInk: '#FFFFFF' },
    { key: 'won', name: 'Won', prob: 100, open: false, color: '#06D6A0', tint: '#D7F8F0', head: '#06D6A0', headInk: '#073B4C' },
    { key: 'lost', name: 'Lost', prob: 0, open: false, color: '#EF476F', tint: '#FCE2E8', head: '#CC456A', headInk: '#FFFFFF' },
  ];
  M.stages.forEach((s, i) => (s.rank = i));
  M.stage = (key) => M.stages.find((s) => s.key === key);

  /* ---------- Organizations and deals ---------- */
  const O = [
    ['Harbour Logistics', 'Logistics', 'Priya Nair'],
    ['Brightwell Dental Group', 'Healthcare', 'Tom Okafor'],
    ['Fernhill Foods', 'Food and drink', 'Elena Rossi'],
    ['Kestrel Engineering', 'Manufacturing', 'Marcus Webb'],
    ['Marlowe & Pike Solicitors', 'Legal', 'Hannah Kowalski'],
    ['Northgate Property', 'Property', 'Daniel Osei'],
    ['Orchard Lane Nursery', 'Education', 'Grace Lindqvist'],
    ['Pennant Accountancy', 'Accounting', 'Samir Haddad'],
    ['Quarry Hill Construction', 'Construction', 'Joanna Pryce'],
    ['Redwood Coffee Co.', 'Retail', 'Luis Ortega'],
    ['Silverline Software', 'Software', 'Mei Tanaka'],
    ['Tidewater Marine Supplies', 'Retail', 'Callum Reid'],
    ['Union Street Studio', 'Marketing', 'Aisha Bello'],
    ['Valley Print Works', 'Manufacturing', 'Peter Novak'],
    ['Westbrook Veterinary', 'Healthcare', 'Ruth Abara'],
    ['Yarrow Energy Services', 'Energy', 'Gareth Lowe'],
    ['Ashdown Training', 'Education', 'Nadia Petrov'],
    ['Birchfield Hotels', 'Hospitality', 'Oliver Grant'],
    ['Copperleaf Interiors', 'Design', 'Sofia Marin'],
    ['Dunmore Haulage', 'Transport', 'Ben Achterberg'],
    ['Elmstead Pharmacy', 'Healthcare', 'Fatima Zahra'],
    ['Foxglove Events', 'Events', 'Jack Mulligan'],
    ['Granite Peak Surveyors', 'Construction', 'Ingrid Olsen'],
    ['Hollis Cleaning Services', 'Facilities', 'Raj Patel'],
  ];
  M.orgs = O.map((o) => ({ name: o[0], industry: o[1], contact: o[2] }));

  // [stage, name, organization, value, close date (days from today, or a date), set probability, furthest stage reached]
  const R = [
    ['new', 'Staff training programme', 16, 18000, 62],
    ['new', 'Fleet tracking pilot', 19, 24500, 75],
    ['new', 'Booking system upgrade', 17, 41000, 90],
    ['new', 'Annual bookkeeping contract', 23, 9600, 48],
    ['new', 'Shopfront refit', 9, 32000, 105],
    ['new', 'Pharmacy stock software', 20, 15800, -6],
    ['qualified', 'Warehouse racking', 0, 56000, 35],
    ['qualified', 'Clinic reception refit', 1, 38500, 41],
    ['qualified', 'Product label printing', 2, 21300, 28, 30],
    ['qualified', 'Site survey package', 22, 27000, 55],
    ['qualified', 'Event staffing, spring', 21, 14400, 70],
    ['qualified', 'Practice management system', 14, 29900, -11],
    ['proposal', 'Machine maintenance plan', 3, 84000, 21],
    ['proposal', 'Contract review retainer', 4, 36000, 14],
    ['proposal', 'Tenant portal build', 5, 67500, 30],
    ['proposal', 'Office fit-out, phase 2', 18, 48200, -4],
    ['proposal', 'Quarterly audit support', 7, 22000, 18],
    ['negotiation', 'Software licences, 50 seats', 10, 72000, 9, 85],
    ['negotiation', 'Site safety equipment', 8, 45600, 12],
    ['negotiation', 'Dock supplies agreement', 11, 31200, -2],
    ['negotiation', 'Brand and web package', 12, 58000, 7],
    ['negotiation', 'Solar survey and design', 15, 93500, 16],

    ['won', 'Shipping label system', 0, 12000, '2026-01-22'],
    ['won', 'Dental chairs, two rooms', 1, 15500, '2026-02-17'],
    ['won', 'Packaging redesign', 2, 14000, '2026-03-06'],
    ['won', 'Brand refresh', 12, 9500, '2026-03-27'],
    ['won', 'Lathe servicing', 3, 21000, '2026-04-14'],
    ['won', 'Lease advisory', 5, 18200, '2026-05-08'],
    ['won', 'Nursery curriculum pack', 6, 17600, '2026-05-29'],
    ['won', 'Annual accounts package', 7, 26500, '2026-06-10'],
    ['won', 'Roofing materials', 8, 22800, '2026-06-24'],
    ['won', 'Espresso machines', 9, 31000, '2026-07-16'],
    ['won', 'Developer tooling licences', 10, 38000, '2026-08-05'],
    ['won', 'Cold chain monitoring', 19, 24400, '2026-08-26'],
    ['won', 'Surgery lighting', 14, 27300, '2026-09-09'],
    ['won', 'Staff handbook and training', 16, 19800, '2026-09-23'],
    ['won', 'Turbine inspection', 15, 52000, '2026-10-07'],
    ['won', 'Hotel signage', 17, 34700, '2026-10-28'],
    ['won', 'Bathroom refurbishment', 18, 41500, '2026-11-04'],
    ['won', 'Conveyor upgrade', 3, 63000, '2026-11-12'],
    ['won', 'Pharmacy fridge units', 20, 28200, '2026-11-25'],
    ['won', 'Cleaning contract, two sites', 23, 16800, '2026-12-03'],
    ['won', 'Training room fit-out', 22, 38000, '2026-12-15'],

    ['lost', 'Data backup service', 4, 19000, '2026-03-18', null, 'proposal'],
    ['lost', 'Fleet insurance review', 19, 12500, '2026-05-21', null, 'qualified'],
    ['lost', 'Press maintenance contract', 13, 7200, '2026-07-09', null, 'new'],
    ['lost', 'Equipment lease', 8, 44000, '2026-09-14', null, 'negotiation'],
    ['lost', 'Staff scheduling tool', 17, 16400, '2026-10-19', null, 'proposal'],
    ['lost', 'Website rebuild', 7, 23000, '2026-11-17', null, 'qualified'],
  ];

  let nextId = 0;
  M.deals = R.map((r, order) => {
    const st = M.stage(r[0]);
    const close = typeof r[4] === 'number' ? addDays(r[4]) : parse(r[4]);
    const d = {
      id: ++nextId,
      order,
      stage: r[0],
      name: r[1],
      org: O[r[2]][0],
      industry: O[r[2]][1],
      contact: O[r[2]][2],
      value: r[3],
      prob: r[5] != null ? r[5] : st.prob,
      close,
      reached: r[6] || r[0],
    };
    d.late = st.open && close < M.today;
    d.daysLate = d.late ? dayDiff(M.today, close) : 0;
    return d;
  });

  // Order of cards in each column. Open stages start in the saved order, Won and Lost newest first.
  // After that the order is whatever was last dropped, as in the real app.
  M.dealById = (id) => M.deals.find((d) => d.id === id);
  M.columns = {};
  M.stages.forEach((s) => {
    const a = M.deals.filter((d) => d.stage === s.key);
    M.columns[s.key] = (s.open ? a : a.sort((x, y) => y.close - x.close)).map((d) => d.id);
  });
  M.inStage = (key) => M.columns[key].map(M.dealById);
  M.customers = new Set(M.deals.filter((d) => d.stage === 'won').map((d) => d.contact));
  M.openDeals = () => M.deals.filter((d) => M.stage(d.stage).open);
  M.expected = (a) => Math.round(sum(a, (d) => d.value * d.prob) / 100);

  /* ---------- Dashboard figures ---------- */
  M.months = (n) => {
    const out = [];
    for (let i = n - 1; i >= 0; i--) {
      const first = new Date(2026, 11 - i, 1);
      const y = first.getFullYear();
      const m = first.getMonth();
      const won = M.deals.filter((x) => x.stage === 'won' && x.close.getFullYear() === y && x.close.getMonth() === m);
      out.push({
        y, m,
        label: m === 0 ? 'Jan ’' + String(y).slice(2) : MON[m],
        short: MON[m],
        long: MONFULL[m] + ' ' + y,
        count: won.length,
        revenue: sum(won, (x) => x.value),
        partial: i === 0,
      });
    }
    return out;
  };

  M.byStage = () => M.stages.filter((s) => s.open).map((s) => {
    const a = M.inStage(s.key);
    return { stage: s, count: a.length, value: sum(a, (d) => d.value), expected: M.expected(a) };
  });

  // How much value reaches each stage: a deal counts at every stage up to the furthest it has been to.
  M.funnel = () => M.stages.slice(0, 5).map((s, i) => {
    const a = M.deals.filter((d) => M.stage(d.reached).rank >= i);
    return { stage: s, count: a.length, value: sum(a, (d) => d.value) };
  });
  M.lost = () => {
    const a = M.deals.filter((d) => d.stage === 'lost');
    return { count: a.length, value: sum(a, (d) => d.value) };
  };

  // [text, type, about, name, days from today]
  const F = [
    ['Send revised quote', 'email', 'deal', 'Dock supplies agreement', -2],
    ['Chase signed order form', 'email', 'deal', 'Office fit-out, phase 2', -4],
    ['Call back about the demo', 'call', 'contact', 'Priya Nair', -5],
    ['Check pharmacy go-live date', 'call', 'deal', 'Pharmacy stock software', -6],
    ['Confirm survey dates', 'note', 'deal', 'Practice management system', -9],
    ['Call to agree final terms', 'call', 'deal', 'Brand and web package', 1],
    ['Send licence proposal', 'email', 'deal', 'Software licences, 50 seats', 2],
    ['Book site visit', 'note', 'deal', 'Site safety equipment', 3],
    ['Follow up after the demo', 'call', 'contact', 'Hannah Kowalski', 5],
    ['Email the draft contract', 'email', 'deal', 'Contract review retainer', 6],
    ['Intro call', 'call', 'contact', 'Elena Rossi', 8],
    ['Review the maintenance quote', 'note', 'deal', 'Machine maintenance plan', 10],
    ['Plan the survey kick-off', 'note', 'deal', 'Solar survey and design', 12],
  ];
  M.followUps = () => F.map((f) => {
    const due = addDays(f[4]);
    const org = f[2] === 'deal' ? M.deals.find((d) => d.name === f[3]).org : O.find((o) => o[2] === f[3])[0];
    return { text: f[0], type: f[1], about: f[2], name: f[3], org, due, overdue: f[4] < 0, days: Math.abs(f[4]) };
  }).sort((a, b) => a.due - b.due);
  M.dueLabel = (f) => {
    if (f.overdue) return M.plural(f.days, 'day') + ' overdue';
    if (f.days === 0) return 'Today';
    if (f.days === 1) return 'Tomorrow';
    return M.dayShort(f.due);
  };

  const at = (day, h, m) => new Date(2026, 11, day, h, m);
  // [when, kind, text, about, name]
  const A = [
    [at(20, 9, 12), 'note', 'Asked for a revised delivery schedule', 'deal', 'Dock supplies agreement'],
    [at(19, 16, 40), 'call', 'Call with Mei Tanaka about the seat count', 'deal', 'Software licences, 50 seats'],
    [at(18, 11, 5), 'stage_move', 'Moved from Proposal to Negotiation', 'deal', 'Solar survey and design'],
    [at(17, 15, 20), 'email', 'Sent proposal, version 2', 'deal', 'Machine maintenance plan'],
    [at(16, 10, 30), 'note', 'Scope agreed in principle', 'deal', 'Contract review retainer'],
    [at(15, 14, 3), 'became_customer', 'Became a customer when Training room fit-out was won', 'contact', 'Ingrid Olsen'],
    [at(15, 14, 2), 'stage_move', 'Moved from Negotiation to Won', 'deal', 'Training room fit-out'],
    [at(14, 9, 45), 'call', 'Left a voicemail about the go-live date', 'deal', 'Pharmacy stock software'],
    [at(12, 17, 10), 'email', 'Sent the site survey package details', 'deal', 'Site survey package'],
    [at(11, 13, 25), 'stage_move', 'Moved from New to Qualified', 'deal', 'Practice management system'],
  ];
  M.recent = () => A.slice(0, 10).map((a) => ({
    when: a[0], kind: a[1], text: a[2], about: a[3], name: a[4],
    org: a[3] === 'deal' ? M.deals.find((d) => d.name === a[4]).org : O.find((o) => o[2] === a[4])[0],
  }));

  /* ---------- Moving a deal: the rules from spec section 1.3 (RUL-6) ---------- */
  // Puts the deal at `index` in the column for `toStage`. If the stage changed, the deal takes the
  // stage's usual probability, Won and Lost set the close date to today, and Won makes the
  // main contact a customer. Each of those is recorded in the recent activity.
  M.moveDeal = (id, toStage, index) => {
    const d = M.dealById(id), from = d.stage, st = M.stage(toStage);
    const fromIdx = M.columns[from].indexOf(id);
    M.columns[from].splice(fromIdx, 1);
    const col = M.columns[toStage];
    index = Math.max(0, Math.min(index, col.length));
    col.splice(index, 0, id);
    const res = { deal: d, from, to: toStage, changed: from !== toStage, closeSet: null, customer: null };
    if (!res.changed) return res;
    const now = new Date();
    const stamp = new Date(2026, 11, 20, Math.max(now.getHours(), 10), now.getMinutes());
    d.stage = toStage;
    d.prob = st.prob;
    if (!st.open) { d.close = new Date(M.today); res.closeSet = d.close; }
    d.late = st.open && d.close < M.today;
    d.daysLate = d.late ? dayDiff(M.today, d.close) : 0;
    if (toStage !== 'lost' && st.rank > M.stage(d.reached).rank) d.reached = toStage;
    A.unshift([stamp, 'stage_move', 'Moved from ' + M.stage(from).name + ' to ' + st.name, 'deal', d.name]);
    if (toStage === 'won' && !M.customers.has(d.contact)) {
      M.customers.add(d.contact);
      res.customer = d.contact;
      A.unshift([new Date(stamp.getTime() + 60000), 'became_customer', 'Became a customer when ' + d.name + ' was won', 'contact', d.contact]);
    }
    return res;
  };
  M.moveMessage = (r) => {
    if (!r.changed) return null;
    let m = 'Moved to ' + M.stage(r.to).name + '.';
    if (r.closeSet) m += ' Close date set to ' + M.date(r.closeSet) + '.';
    if (r.customer) m += ' ' + r.customer + ' is now a customer.';
    return m;
  };

  M.toast = (msg) => {
    let box = document.querySelector('.toasts');
    if (!box) {
      box = document.createElement('div');
      box.className = 'toasts';
      box.setAttribute('role', 'status');
      document.body.appendChild(box);
    }
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 250); }, 4500);
  };

  /* ---------- Drag and drop on the pipeline board ---------- */
  // Press a card and move: it lifts, the column under the pointer turns green and shows a gap
  // where the card will land. Release to drop. Escape cancels. The board scrolls when the
  // pointer nears its edges. `onChange` redraws the screen after a drop.
  M.enableDrag = (board, onChange) => {
    let s = null, raf = 0;

    const clear = () => {
      cancelAnimationFrame(raf);
      if (!s) return;
      if (s.ghost) s.ghost.remove();
      if (s.slot) s.slot.remove();
      board.querySelectorAll('.col.over').forEach((c) => c.classList.remove('over'));
      s.card.style.display = '';
      document.body.classList.remove('dragging');
      s = null;
    };

    const target = () => {
      let col = null;
      for (const el of document.elementsFromPoint(s.px, s.py)) {
        const c = el.closest && el.closest('.col');
        if (c && board.contains(c)) { col = c; break; }
      }
      if (!col) return;
      if (col !== s.col) { s.col.classList.remove('over'); s.col = col; col.classList.add('over'); }
      const list = col.querySelector('.cards');
      const cards = [...list.children].filter((c) => c.classList.contains('card') && c !== s.card);
      const next = cards.find((c) => { const r = c.getBoundingClientRect(); return s.py < r.top + r.height / 2; });
      if (next) { if (s.slot.nextElementSibling !== next) list.insertBefore(s.slot, next); }
      else if (list.lastElementChild !== s.slot) list.appendChild(s.slot);
    };

    const tick = () => {
      if (!s) return;
      const b = board.getBoundingClientRect(), list = s.col.querySelector('.cards'), l = list.getBoundingClientRect();
      if (s.px < b.left + 80) board.scrollLeft -= 16; else if (s.px > b.right - 80) board.scrollLeft += 16;
      if (s.py < l.top + 60) list.scrollTop -= 12; else if (s.py > l.bottom - 60) list.scrollTop += 12;
      target();
      raf = requestAnimationFrame(tick);
    };

    board.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || s) return;
      const card = e.target.closest('.card');
      if (!card || e.target.closest('button, a')) return;
      s = { card, id: +card.dataset.id, x0: e.clientX, y0: e.clientY, px: e.clientX, py: e.clientY, active: false };
    });

    window.addEventListener('pointermove', (e) => {
      if (!s) return;
      s.px = e.clientX; s.py = e.clientY;
      if (!s.active) {
        if (Math.hypot(s.px - s.x0, s.py - s.y0) < 5) return;
        const r = s.card.getBoundingClientRect();
        s.active = true; s.dx = s.x0 - r.left; s.dy = s.y0 - r.top;
        const ghost = s.card.cloneNode(true);
        ghost.classList.add('ghost');
        ghost.removeAttribute('data-id'); ghost.removeAttribute('tabindex');
        ghost.style.width = r.width + 'px'; ghost.style.height = r.height + 'px';
        document.body.appendChild(ghost); s.ghost = ghost;
        const slot = document.createElement('div');
        slot.className = 'drop-slot'; slot.style.height = r.height + 'px';
        s.card.parentNode.insertBefore(slot, s.card); s.slot = slot;
        s.card.style.display = 'none';
        s.col = s.card.closest('.col'); s.col.classList.add('over');
        document.body.classList.add('dragging');
        raf = requestAnimationFrame(tick);
      }
      s.ghost.style.left = (s.px - s.dx) + 'px';
      s.ghost.style.top = (s.py - s.dy) + 'px';
      target();
    });

    window.addEventListener('pointerup', () => {
      if (!s) return;
      if (!s.active) { s = null; return; }
      const list = s.col.querySelector('.cards'), stage = s.col.dataset.stage, id = s.id;
      let index = 0;
      for (const c of list.children) { if (c === s.slot) break; if (c.classList.contains('card') && c !== s.card) index++; }
      const scroll = {};
      board.querySelectorAll('.col').forEach((c) => { scroll[c.dataset.stage] = c.querySelector('.cards').scrollTop; });
      clear();
      const r = M.moveDeal(id, stage, index);
      onChange(r);
      board.querySelectorAll('.col').forEach((c) => { c.querySelector('.cards').scrollTop = scroll[c.dataset.stage] || 0; });
      const landed = board.querySelector('.card[data-id="' + id + '"]');
      if (landed) landed.classList.add('landed');
      const msg = M.moveMessage(r);
      if (msg) M.toast(msg);
    });
    window.addEventListener('pointercancel', () => { if (s) clear(); });
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && s && s.active) clear(); });
  };

  M.kpis = (months) => {
    const open = M.openDeals();
    const mo = M.months(months);
    const fu = M.followUps();
    return {
      openValue: sum(open, (d) => d.value),
      openCount: open.length,
      expected: M.expected(open),
      wonRevenue: sum(mo, (m) => m.revenue),
      wonCount: sum(mo, (m) => m.count),
      overdue: fu.filter((f) => f.overdue).length,
      late: open.filter((d) => d.late).length,
    };
  };

  /* ---------- Icons (Lucide style, 24 grid) ---------- */
  const P = {
    dashboard: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
    org: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    deals: '<rect width="20" height="14" x="2" y="7" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
    pipeline: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/><path d="M15 3v18"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    note: '<path d="M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8Z"/><path d="M15 3v4a2 2 0 0 0 2 2h4"/>',
    move: '<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/>',
    badge: '<path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/><path d="m9 12 2 2 4-4"/>',
    calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    trend: '<path d="M16 7h6v6"/><path d="m22 7-8.5 8.5-5-5L2 17"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    coins: '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M7 6h1v4"/><path d="m16.71 13.88.7.71-2.82 2.82"/>',
    layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  };
  M.icon = (name, size, sw) => '<svg width="' + (size || 20) + '" height="' + (size || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (sw || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + P[name] + '</svg>';
  M.kindIcon = (k) => ({ note: 'note', call: 'phone', email: 'mail', stage_move: 'move', became_customer: 'badge' }[k]);

  /* ---------- Chart helpers ---------- */
  M.ticks = (max, want) => {
    const x = Math.max(max, 1) / (want || 4);
    const p = Math.pow(10, Math.floor(Math.log10(x)));
    const f = x / p;
    const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
    const top = Math.ceil(max / step) * step;
    const values = [];
    for (let v = 0; v <= top + 1e-9; v += step) values.push(v);
    return { max: top, values };
  };

  // Where to print a value label so it stays off the line: above or below a peak or dip,
  // above-left while the line climbs through the point, above-right while it falls through.
  M.labelPos = (vals, i) => {
    const n = vals.length, v = vals[i], p = i > 0 ? vals[i - 1] : null, q = i < n - 1 ? vals[i + 1] : null;
    if (p == null) return q == null || q <= v ? 'up' : 'down';
    if (q == null) return p <= v ? 'up' : 'down';
    if (p <= v && q <= v) return 'up';
    if (p >= v && q >= v) return 'down';
    return p < v ? 'upleft' : 'upright';
  };
  M.labelAt = (px, py, pos, gap) => {
    gap = gap || 14;
    if (pos === 'down') return { x: px, y: py + gap + 10, a: 'middle' };
    if (pos === 'upleft') return { x: px - 10, y: py - gap + 4, a: 'end' };
    if (pos === 'upright') return { x: px + 10, y: py - gap + 4, a: 'start' };
    return { x: px, y: py - gap, a: 'middle' };
  };

  // Draws into el whenever its width changes (and when it first becomes visible).
  M.mount = (el, fn) => {
    let w = 0;
    // Widths under 160 px only happen while the page is being laid out or captured, so skip them.
    const run = () => { const nw = Math.round(el.clientWidth); if (nw >= 160 && nw !== w) { w = nw; fn(nw); } };
    new ResizeObserver(run).observe(el);
    run();
    return { redraw: () => { w = 0; run(); } };
  };

  // Show one view at a time, chosen by the address (#dashboard or #pipeline).
  M.route = (names, onChange) => {
    const go = () => {
      const h = location.hash.slice(1);
      const name = names.includes(h) ? h : names[0];
      document.querySelectorAll('.view').forEach((v) => v.classList.toggle('on', v.id === name));
      document.querySelectorAll('[data-nav]').forEach((a) => {
        const on = a.dataset.nav === name;
        a.classList.toggle('on', on);
        if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      });
      if (onChange) onChange(name);
    };
    window.addEventListener('hashchange', go);
    go();
  };

  /* ---------- Tooltip for anything with data-tip ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    const tip = document.createElement('div');
    tip.className = 'tip';
    document.body.appendChild(tip);
    document.addEventListener('mousemove', (e) => {
      const t = e.target.closest && e.target.closest('[data-tip]');
      if (!t) { tip.style.opacity = 0; return; }
      tip.innerHTML = t.getAttribute('data-tip');
      tip.style.opacity = 1;
      const r = tip.getBoundingClientRect();
      let x = e.clientX + 14, y = e.clientY - r.height - 12;
      if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 14;
      if (y < 8) y = e.clientY + 18;
      tip.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    });
  });
})();
