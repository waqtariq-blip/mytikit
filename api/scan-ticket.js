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

// POST /api/scan-ticket { code, pin } — checks a paid ticket in at the gate
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { code, pin } = req.body || {};
  if (!authorised(pin)) return res.status(401).json({ error: 'Wrong gate PIN' });
  if (!code) return res.status(400).json({ error: 'code required' });

  // QR holds the booking reference; accept a full ticket URL too
  let ref = String(code).trim();
  const m = ref.match(/MYT-[A-Z0-9]{6}/i);
  if (m) ref = m[0];

  const { data, error } = await supabase.rpc('scan_ticket', { p_ref: ref });
  if (error) return res.status(500).json({ error: error.message });
  res.status(200).json(data);
}
