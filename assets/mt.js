/* mytikit.pk shared runtime: API, wallet, motion, helpers */
(function () {
  'use strict';

  const CONFIG = {
    feeRate: 0.025,
    holdSeconds: 600,
    lowStock: 30,
    // TODO(Waqas): set the organiser sales WhatsApp number, e.g. '923001234567'
    salesWhatsApp: '',
    salesEmail: 'hello@mytikit.pk',
    bank: {
      name: 'mytikit',  // TODO(Waqas): real account title
      account: '0102-0123456789',
      iban: 'PK36MEZN0001020123456789',
      bank: 'Meezan Bank'
    }
  };

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const qs = new URLSearchParams(location.search);
  if (qs.get('demo') === '1') { try { sessionStorage.setItem('mt.demo', '1'); } catch (e) {} }
  const demoForced = (() => { try { return sessionStorage.getItem('mt.demo') === '1'; } catch (e) { return false; } })();
  // Sample data only when explicitly asked for with ?demo=1. A live site never silently shows fake events.
  const demoAllowed = demoForced;

  /* ---------------- helpers ---------------- */
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rs = n => 'Rs. ' + Math.round(Number(n) || 0).toLocaleString('en-PK');
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function parseTime(t) {
    if (!t) return null;
    const m = String(t).trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
    if (!m) return null;
    let h = parseInt(m[1], 10); const min = parseInt(m[2] || '0', 10);
    const ap = (m[3] || '').toLowerCase();
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    return { h, min };
  }
  function eventStart(ev, which = 'event_time') {
    if (!ev || !ev.event_date) return null;
    const base = String(ev.event_date).slice(0, 10).split('-').map(Number);
    if (base.length < 3 || base.some(isNaN)) { const d = new Date(ev.event_date); return isNaN(d) ? null : d; }
    const t = parseTime(ev[which]) || parseTime(ev.event_time) || { h: 19, min: 0 };
    return new Date(base[0], base[1] - 1, base[2], t.h, t.min);
  }
  function fmtDate(ev, style = 'short') {
    const d = eventStart(ev); if (!d) return '';
    const endIso = ev.end_date ? String(ev.end_date).slice(0, 10) : '';
    if (endIso && endIso !== String(ev.event_date).slice(0, 10)) {
      const e = new Date(endIso + 'T12:00:00');
      return style === 'long'
        ? d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric' }) + ' to ' + e.toLocaleDateString('en-GB', { weekday: 'long' }) + ' ' + e.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
        : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' }) + ' to ' + e.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
    }
    const o = style === 'long'
      ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }
      : { weekday: 'short', day: 'numeric', month: 'short' };
    return d.toLocaleDateString('en-GB', o);
  }
  function minPrice(ev) {
    const t = (ev.ticket_types || []).filter(x => !x.sold_out && x.available !== 0);
    if (!t.length) return null;
    return Math.min(...t.map(x => x.price));
  }
  function stockInfo(ev) {
    const tt = ev.ticket_types || [];
    if (!tt.length) return null;
    const live = tt.filter(t => !t.sold_out && t.available > 0);
    if (!live.length) return { soldOut: true, left: 0 };
    const left = live.reduce((s, t) => s + (t.available || 0), 0);
    const lowest = Math.min(...live.map(t => t.available));
    return { soldOut: false, left, lowest, low: lowest <= CONFIG.lowStock };
  }

  /* ---------------- preview data ---------------- */
  function addDays(n) { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }
  const DEMO_EVENTS = [
    {
      slug: 'karachi-eat-2027', name: 'Karachi Eat Festival 2027', category: 'Food festival', city: 'Karachi',
      venue: 'Beach View Park, Clifton', event_date: addDays(23), event_time: '4:00 PM', doors_time: '3:30 PM', image_class: 'brown',
      description: 'Three days of the city’s best food stalls, live music and family zones by the sea. Your ticket gets you in on the day you choose. Kids under 5 enter free.',
      ticket_types: [
        { id: 'kef-day', name: 'Day pass', description: 'Entry for one person on one day', price: 1500, available: 412, capacity: 1500 },
        { id: 'kef-family', name: 'Family pass', description: 'Entry for 4 people on one day', price: 5000, available: 18, capacity: 300 },
        { id: 'kef-3day', name: 'All-weekend pass', description: 'Entry for one person on all three days', price: 3500, available: 96, capacity: 400 }
      ]
    },
    {
      slug: 'qawwali-frere-hall', name: 'Qawwali Night at Frere Hall', category: 'Music', city: 'Karachi',
      venue: 'Frere Hall Gardens', event_date: addDays(9), event_time: '9:00 PM', doors_time: '8:00 PM', image_class: 'teal',
      description: 'An open-air qawwali under the lights of Frere Hall. Floor seating up front, chairs at the back. Chai stalls open from 8.',
      ticket_types: [
        { id: 'qw-floor', name: 'Floor seating', description: 'Gaddas near the stage', price: 2500, available: 24, capacity: 200 },
        { id: 'qw-chair', name: 'Chairs', description: 'Raised seating at the back', price: 1800, available: 140, capacity: 300 }
      ]
    },
    {
      slug: 'standup-napa', name: 'Late Night Stand-up', category: 'Comedy', city: 'Karachi',
      venue: 'NAPA Complex', event_date: addDays(4), event_time: '8:30 PM', doors_time: '8:00 PM', image_class: 'pink',
      description: 'Five Karachi comics, one tight hour of new material. 16+ only.',
      ticket_types: [
        { id: 'su-std', name: 'Standard', description: 'Rows F to M', price: 1500, available: 61, capacity: 180 },
        { id: 'su-front', name: 'Front rows', description: 'Rows A to E', price: 3000, available: 0, capacity: 60, sold_out: true }
      ]
    }
  ];
  const demoStore = {
    all() { try { return JSON.parse(localStorage.getItem('mt.demoBookings') || '{}'); } catch (e) { return {}; } },
    save(o) { try { localStorage.setItem('mt.demoBookings', JSON.stringify(o)); } catch (e) {} }
  };
  function demoRef() {
    const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let r = 'MYT-';
    for (let i = 0; i < 6; i++) r += c[Math.floor(Math.random() * c.length)];
    return r;
  }
  const demoApi = {
    events: () => DEMO_EVENTS.map(({ ticket_types, ...e }) => e),
    event: slug => DEMO_EVENTS.find(e => e.slug === slug) || { error: 'Event not found' },
    createBooking(body) {
      const ev = DEMO_EVENTS.find(e => e.slug === body.event_slug);
      if (!ev) return { error: 'Event not found' };
      const sub = (body.items || []).reduce((s, i) => s + (i.subtotal || 0), 0);
      const total = sub + Math.round(sub * CONFIG.feeRate);
      const ref = demoRef();
      const all = demoStore.all();
      all[ref] = { booking_ref: ref, status: 'pending', total_amount: total, items: body.items, event: ev, customer: { fname: body.fname, lname: body.lname } };
      demoStore.save(all);
      return { booking_ref: ref, total };
    },
    booking(ref) {
      const b = demoStore.all()[ref];
      if (!b) return { error: 'Booking not found' };
      // Simulate admin verification ~45s after payment submission
      if (b.status === 'payment_submitted' && Date.now() - (b.submitted_at || 0) > 45000) {
        b.status = 'confirmed'; const all = demoStore.all(); all[ref] = b; demoStore.save(all);
      }
      return b;
    },
    submitPayment(body) {
      const all = demoStore.all(); const b = all[body.booking_ref];
      if (!b) return { error: 'Booking not found' };
      b.status = 'payment_submitted'; b.txn_ref = body.txn_ref; b.submitted_at = Date.now();
      demoStore.save(all);
      return { ok: true };
    }
  };

  /* ---------------- API with preview fallback ---------------- */
  let usingDemo = false;
  function markDemo() {
    if (usingDemo) return; usingDemo = true;
    const show = () => {
      if ($('.preview-ribbon')) return;
      const r = document.createElement('div');
      r.className = 'preview-ribbon'; r.setAttribute('role', 'status');
      r.textContent = 'Preview mode: showing sample events because the live events feed did not respond. Bookings here are not real.';
      document.body.prepend(r);
    };
    document.body ? show() : document.addEventListener('DOMContentLoaded', show);
  }
  async function call(path, opts, fallback) {
    if (usingDemo && demoAllowed) return fallback();
    try {
      const res = await fetch(path, opts);
      const type = res.headers.get('content-type') || '';
      if (!type.includes('json')) throw new Error('Non-JSON response');
      const data = await res.json();
      if (res.status >= 500) throw new Error(data.error || 'Server error');
      if (!res.ok && data && !Array.isArray(data) && !data.error) data.error = 'Request failed';
      return data;
    } catch (err) {
      if (!demoAllowed) throw err;
      markDemo();
      return fallback();
    }
  }
  const post = body => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const api = {
    events: () => call('/api/events', undefined, demoApi.events),
    event: slug => call('/api/event?slug=' + encodeURIComponent(slug), undefined, () => demoApi.event(slug)),
    createBooking: body => call('/api/bookings', post(body), () => demoApi.createBooking(body)),
    booking: ref => call('/api/bookings?ref=' + encodeURIComponent(ref), undefined, () => demoApi.booking(ref)),
    submitPayment: body => call('/api/submit-payment', post(body), () => demoApi.submitPayment(body)),
    get demo() { return usingDemo; }
  };

  /* ---------------- booking status ---------------- */
  function statusOf(raw) {
    const s = String(raw || '').toLowerCase();
    if (/(confirm|verified|paid|approved|issued|complete)/.test(s)) return { key: 'ok', label: 'Confirmed', step: 3 };
    if (/(cancel|reject|expire|fail|void)/.test(s)) return { key: 'todo', label: 'Cancelled', step: -1 };
    if (/(submit|verif|review)/.test(s)) return { key: 'wait', label: 'Verifying payment', step: 2 };
    return { key: 'todo', label: 'Awaiting payment', step: 1 };
  }

  /* ---------------- wallet (this device) ---------------- */
  const WKEY = 'mytikit.wallet';
  const wallet = {
    list() { try { return JSON.parse(localStorage.getItem(WKEY) || '[]'); } catch (e) { return []; } },
    get(ref) { return wallet.list().find(t => t.ref === ref) || null; },
    upsert(t) {
      const all = wallet.list(); const i = all.findIndex(x => x.ref === t.ref);
      const isNew = i < 0;
      if (isNew) all.unshift(Object.assign({ savedAt: Date.now() }, t)); else all[i] = Object.assign(all[i], t);
      try { localStorage.setItem(WKEY, JSON.stringify(all)); } catch (e) {}
      updateBadge(isNew);
      return all;
    },
    remove(ref) {
      const all = wallet.list().filter(t => t.ref !== ref);
      try { localStorage.setItem(WKEY, JSON.stringify(all)); } catch (e) {}
      updateBadge(false);
    },
    fromBooking(ref, b) {
      const out = { ref };
      const status = b.status || b.payment_status;
      if (status) out.status = status;
      const total = b.total_amount ?? b.total;
      if (total != null) out.total = total;
      const qty = (b.items || []).reduce((s, i) => s + (i.quantity || 0), 0);
      if (qty) out.qty = qty;
      if (b.event && b.event.name) out.event = snap(passView(b.event, b.items));
      if (Array.isArray(b.attendees) && b.attendees.length) out.attendees = b.attendees;
      return out;
    }
  };
  // For day passes: show the pass's own date and gate time instead of the festival's first day
  function passView(ev, items) {
    const tt = (items || []).map(i => i.ticket_type || i).find(t => t && t.valid_date);
    if (!ev || !tt) return ev;
    const m = String(tt.description || '').match(/Gates\s+(\d{1,2}(?::\d{2})?)\s*([ap]m)/i);
    const time = m ? (m[1].includes(':') ? m[1] : m[1] + ':00') + ' ' + m[2].toUpperCase() : ev.event_time;
    return Object.assign({}, ev, { event_date: tt.valid_date, end_date: null, event_time: time, doors_time: time });
  }
  function snap(ev) {
    return { slug: ev.slug, name: ev.name, venue: ev.venue, city: ev.city, category: ev.category, event_date: ev.event_date, event_time: ev.event_time, doors_time: ev.doors_time, image_class: ev.image_class, image_url: ev.image_url || ev.poster_url };
  }
  function updateBadge(bump) {
    const n = wallet.list().length;
    $$('.wallet-count').forEach(el => {
      el.textContent = n; el.classList.toggle('show', n > 0);
      if (bump && !reduced) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
    });
  }

  /* ---------------- posters ---------------- */
  function poster(ev, opts = {}) {
    const img = ev.image_url || ev.poster_url;
    const tone = ev.image_class || 'green';
    const chips = opts.chips || '';
    return `<div class="poster${img ? ' has-img' : ''}" data-tone="${esc(tone)}">
      ${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : ''}
      ${chips ? `<div class="poster-chip">${chips}</div>` : ''}
      <div class="poster-word" aria-hidden="true">${esc(ev.name || '')}</div>
    </div>`;
  }

  /* ---------------- countdown ---------------- */
  function countdown(el, target, opts = {}) {
    if (!el || !target) return;
    const units = opts.units || [['d', 'days'], ['h', 'hrs'], ['m', 'min'], ['s', 'sec']];
    el.innerHTML = units.map(([k, l]) => `<span class="cd-unit"><span class="cd-num" data-k="${k}">00</span><span class="cd-label">${l}</span></span>`).join('');
    const nums = {}; $$('.cd-num', el).forEach(n => nums[n.dataset.k] = n);
    function tick() {
      let ms = Math.max(0, target - Date.now());
      const v = { d: Math.floor(ms / 864e5), h: Math.floor(ms / 36e5) % 24, m: Math.floor(ms / 6e4) % 60, s: Math.floor(ms / 1e3) % 60 };
      for (const k in nums) {
        const t = String(v[k]).padStart(2, '0');
        if (nums[k].textContent !== t) {
          nums[k].textContent = t;
          if (!reduced) { nums[k].classList.remove('flip'); void nums[k].offsetWidth; nums[k].classList.add('flip'); }
        }
      }
      if (ms <= 0) { clearInterval(iv); opts.onEnd && opts.onEnd(); }
    }
    tick(); const iv = setInterval(tick, 1000);
    el.setAttribute('aria-label', 'Starts ' + target.toLocaleString('en-GB'));
    return () => clearInterval(iv);
  }

  /* ---------------- jhalar (chain fringe) ---------------- */
  const BEAD_COLORS = ['var(--yellow)', 'var(--pink)', 'var(--teal)', 'var(--pink)'];
  function jhalar(host, animate = true) {
    if (!host) return;
    const w = host.clientWidth || window.innerWidth;
    const gap = w < 600 ? 22 : 28;
    const n = Math.ceil(w / gap) + 1;
    let beads = '';
    for (let i = 0; i < n; i++) {
      const x = i * gap + gap / 2;
      const c = BEAD_COLORS[i % 4];
      const long = i % 2 === 0;
      const len = long ? 12 : 6;
      beads += `<g class="bead" style="--i:${i}">
        <line x1="${x}" y1="5" x2="${x}" y2="${5 + len}" stroke="var(--yellow)" stroke-width="1.5"/>
        <circle cx="${x}" cy="${7 + len}" r="2.2" fill="var(--yellow)"/>
        <path d="M${x} ${9 + len} c5 4 6 10 0 ${long ? 15 : 11} c-6 -${long ? 5 : 1} -5 -11 0 -${long ? 15 : 11}z" fill="${c}"/>
        <circle cx="${x}" cy="${(long ? 17 : 15) + len}" r="1.6" fill="#fff" opacity=".85"/>
      </g>`;
    }
    host.innerHTML = `<svg viewBox="0 0 ${w} 46" preserveAspectRatio="none" aria-hidden="true">
      <rect x="0" y="0" width="${w}" height="5" fill="var(--pink)"/>
      <rect x="0" y="5" width="${w}" height="2" fill="var(--yellow)"/>${beads}</svg>`;
    if (animate && !reduced) requestAnimationFrame(() => host.classList.add('ready'));
    host._gap = gap;
  }
  function jiggle(host, clientX) {
    if (!host || reduced) return;
    const gap = host._gap || 28;
    const rect = host.getBoundingClientRect();
    const center = (clientX - rect.left) / gap;
    $$('.bead', host).forEach((b, i) => b.style.setProperty('--d', Math.round(Math.abs(i - center) * 25)));
    host.classList.remove('ready', 'jiggle'); void host.offsetWidth; host.classList.add('jiggle');
  }

  /* ---------------- tilt ---------------- */
  function tilt(card, max = 10) {
    if (!card || reduced) return;
    const stage = card.parentElement;
    stage.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      card.classList.add('tilting');
      card.style.transform = `rotateY(${(px - .5) * max * 2}deg) rotateX(${(.5 - py) * max * 2}deg) translateZ(0)`;
      card.style.setProperty('--gx', px * 100 + '%'); card.style.setProperty('--gy', py * 100 + '%');
    });
    stage.addEventListener('pointerleave', () => { card.classList.remove('tilting'); card.style.transform = ''; });
  }

  /* ---------------- confetti ---------------- */
  function confetti() {
    if (reduced) return;
    const cv = document.createElement('canvas'); cv.className = 'confetti';
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; document.body.appendChild(cv);
    const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
    const cols = ['#FFC21A', '#FF2E7E', '#0FA3A0', '#E63B2E', '#FFFFFF'];
    const P = Array.from({ length: 150 }, () => ({
      x: innerWidth / 2 + (Math.random() - .5) * 120, y: innerHeight * .32,
      vx: (Math.random() - .5) * 14, vy: -Math.random() * 13 - 4,
      s: Math.random() * 7 + 5, r: Math.random() * 6, vr: (Math.random() - .5) * .3,
      c: cols[Math.floor(Math.random() * cols.length)], k: Math.random() < .5
    }));
    const t0 = performance.now();
    (function frame(t) {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      P.forEach(p => {
        p.vy += .32; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
        if (p.k) { ctx.beginPath(); ctx.moveTo(0, -p.s / 2); ctx.lineTo(p.s / 2, 0); ctx.lineTo(0, p.s / 2); ctx.lineTo(-p.s / 2, 0); ctx.fill(); }
        else ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        ctx.restore();
      });
      if (t - t0 < 3600) requestAnimationFrame(frame); else cv.remove();
    })(t0);
  }

  /* ---------------- QR ---------------- */
  function qr(el, text, size = 116) {
    if (!el || !window.QRCode) return;
    el.querySelectorAll('canvas,img').forEach(n => n.remove());
    new QRCode(el, { text, width: size, height: size, colorDark: '#06291A', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M });
    el.setAttribute('role', 'img'); el.setAttribute('aria-label', 'Ticket QR code for ' + text);
  }

  /* ---------------- share + calendar ---------------- */
  function ticketUrl(ref) { return new URL('confirmation.html?booking_ref=' + encodeURIComponent(ref), location.href).href; }
  function whatsappShare(t) {
    const ev = t.event || {};
    const msg = `My ticket for ${ev.name || 'the event'}${ev.event_date ? ' on ' + fmtDate(ev, 'long') : ''}${ev.venue ? ' at ' + ev.venue : ''}.\nBooking ref: ${t.ref}\n${ticketUrl(t.ref)}`;
    return 'https://wa.me/?text=' + encodeURIComponent(msg);
  }
  function downloadIcs(t) {
    const ev = t.event || {}; const start = eventStart(ev); if (!start) return;
    const end = new Date(start.getTime() + 3 * 36e5);
    const f = d => d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + 'T' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0') + '00';
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//mytikit.pk//EN', 'BEGIN:VEVENT',
      'UID:' + t.ref + '@mytikit.pk', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
      'DTSTART;TZID=Asia/Karachi:' + f(start), 'DTEND;TZID=Asia/Karachi:' + f(end),
      'SUMMARY:' + (ev.name || 'Event'), 'LOCATION:' + [ev.venue, ev.city].filter(Boolean).join(', '),
      'DESCRIPTION:Booking ref ' + t.ref + '. Show your QR at the gate. ' + ticketUrl(t.ref),
      'BEGIN:VALARM', 'TRIGGER:-PT3H', 'ACTION:DISPLAY', 'DESCRIPTION:' + (ev.name || 'Event') + ' today', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    a.download = (ev.slug || 'mytikit') + '.ics'; document.body.appendChild(a); a.click(); a.remove();
    toast('Calendar file downloaded');
  }

  /* ---------------- gate mode (full-screen QR) ---------------- */
  let gateEl, wakeLock = null, lastFocus = null;
  function gate(t) {
    if (!gateEl) {
      gateEl = document.createElement('div');
      gateEl.className = 'gate'; gateEl.setAttribute('role', 'dialog'); gateEl.setAttribute('aria-modal', 'true'); gateEl.setAttribute('aria-labelledby', 'gate-h');
      gateEl.innerHTML = `<button class="btn ghost sm gate-close" type="button">Close</button>
        <h2 id="gate-h"></h2><p id="gate-p"></p>
        <div class="qr scan" id="gate-qr"></div>
        <div class="ref" id="gate-ref"></div>
        <p id="gate-s"></p>`;
      document.body.appendChild(gateEl);
      gateEl.querySelector('.gate-close').addEventListener('click', closeGate);
      gateEl.addEventListener('keydown', e => { if (e.key === 'Escape') closeGate(); });
    }
    const ev = t.event || {};
    const st = statusOf(t.status);
    gateEl.querySelector('#gate-h').textContent = ev.name || 'Your ticket';
    gateEl.querySelector('#gate-p').textContent = [fmtDate(ev, 'long'), ev.venue].filter(Boolean).join(', ');
    gateEl.querySelector('#gate-ref').textContent = t.ref;
    gateEl.querySelector('#gate-s').textContent = st.step === 3
      ? `Admits ${t.qty || 1}. Turn your brightness up and hold the phone flat to the scanner.`
      : 'Payment not verified yet. This QR will scan once our team confirms your transfer.';
    const box = gateEl.querySelector('#gate-qr');
    qr(box, t.ref, Math.min(340, Math.round(innerWidth * .74)));
    box.classList.remove('scan'); void box.offsetWidth; box.classList.add('scan');
    lastFocus = document.activeElement;
    gateEl.classList.add('open');
    gateEl.querySelector('.gate-close').focus();
    if ('wakeLock' in navigator) navigator.wakeLock.request('screen').then(l => wakeLock = l).catch(() => {});
  }
  function closeGate() {
    if (!gateEl) return;
    gateEl.classList.remove('open');
    if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
    if (lastFocus) lastFocus.focus();
  }

  /* ---------------- toast ---------------- */
  let toastEl, toastT;
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'toast'; toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  /* ---------------- chrome ---------------- */
  function initChrome() {
    updateBadge(false);
    const j = $('.jhalar');
    if (j) {
      jhalar(j, !j.classList.contains('static'));
      let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => jhalar(j, false), 200); });
      const nav = $('.nav');
      if (nav) {
        let last = 0;
        nav.addEventListener('pointerenter', e => { if (Date.now() - last > 1800) { last = Date.now(); jiggle(j, e.clientX); } });
      }
    }
    const yr = $('#year'); if (yr) yr.textContent = new Date().getFullYear();
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', initChrome) : initChrome();

  window.MT = { CONFIG, api, wallet, snap, passView, statusOf, poster, countdown, tilt, confetti, qr, toast, gate, whatsappShare, downloadIcs, ticketUrl, eventStart, fmtDate, minPrice, stockInfo, rs, esc, $, $$, reduced, qs };
})();
