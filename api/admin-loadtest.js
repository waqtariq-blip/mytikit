import { createClient } from '@supabase/supabase-js';
import { timingSafeEqual } from 'crypto';

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY);

function authorised(req) {
  const token = String(req.headers['authorization'] || '').replace('Bearer ', '').trim();
  const pass = String(process.env.ADMIN_PASSWORD || '');
  const a = Buffer.from(token), b = Buffer.from(pass);
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
}

// GET  /api/admin-loadtest  -> how many dummy bookings exist
// POST /api/admin-loadtest {action:'cleanup'} -> delete every dummy booking and restore pass counts
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (!authorised(req)) return res.status(401).json({ error: 'Unauthorized' });

  const action = req.method === 'POST' ? (req.body || {}).action : 'count';
  if (!['count', 'cleanup'].includes(action)) return res.status(400).json({ error: 'Unknown action' });

  const { data, error } = await supabase.rpc('admin_loadtest', { p_action: action });
  if (error) return res.status(500).json({ error: error.message });
  res.status(200).json(data);
}
