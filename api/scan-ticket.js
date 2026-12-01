import { createClient } from '@supabase/supabase-js';
import { timingSafeEqual } from 'crypto';

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY);

function same(a, b) {
  const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || ''));
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

function authorised(pin) {
  return [process.env.GATE_PIN, process.env.ADMIN_PASSWORD].filter(Boolean).some(p => same(pin, p));
}

const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

// POST /api/scan-ticket
//   { pin, code }                              -> check one ticket in (online scan)
//   { pin, action: 'manifest', date }          -> every paid ticket valid that day (offline list)
//   { pin, action: 'updates', date, since }    -> check-ins made anywhere since a time
//   { pin, action: 'push', checkins: [...] }   -> upload check-ins made while offline
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const body = req.body || {};
  if (!authorised(body.pin)) return res.status(401).json({ error: 'Wrong gate PIN' });

  if (body.action === 'manifest') {
    if (!isDate(body.date)) return res.status(400).json({ error: 'date required' });
    const { data, error } = await supabase.rpc('gate_manifest', { p_date: body.date });
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ date: body.date, at: new Date().toISOString(), tickets: data || [] });
  }

  if (body.action === 'updates') {
    if (!isDate(body.date)) return res.status(400).json({ error: 'date required' });
    const since = body.since && !isNaN(Date.parse(body.since)) ? body.since : new Date(0).toISOString();
    const { data, error } = await supabase.rpc('gate_updates', { p_date: body.date, p_since: since });
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json(data);
  }

  if (body.action === 'push') {
    const items = (Array.isArray(body.checkins) ? body.checkins : []).slice(0, 500)
      .filter(c => c && /^MYT-[A-Z0-9]{6}$/i.test(c.r) && !isNaN(Date.parse(c.at)))
      .map(c => ({ r: String(c.r).toUpperCase(), at: c.at }));
    if (!items.length) return res.status(200).json({ applied: 0, conflicts: [] });
    const { data, error } = await supabase.rpc('gate_push', { p_items: items });
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json(data);
  }

  if (!body.code) return res.status(400).json({ error: 'code required' });

  // QR holds the booking reference; accept a full ticket URL too
  let ref = String(body.code).trim();
  const m = ref.match(/MYT-[A-Z0-9]{6}/i);
  if (m) ref = m[0];

  const { data, error } = await supabase.rpc('scan_ticket', { p_ref: ref });
  if (error) return res.status(500).json({ error: error.message });
  res.status(200).json(data);
}
