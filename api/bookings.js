import { createClient } from '@supabase/supabase-js';
import { randomInt } from 'crypto';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
);

function generateRef() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let ref = 'MYT-';
  for (let i = 0; i < 6; i++) ref += chars[randomInt(chars.length)];
  return ref;
}

const clean = (v, max = 80) => String(v ?? '').trim().slice(0, max);

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') return res.status(200).end();

  // GET /api/bookings?ref=MYT-XXXXXX — booking for the confirmation page.
  // Contact details (phone, email, CNIC) are not returned.
  if (req.method === 'GET') {
    const { ref } = req.query;
    if (!ref) return res.status(400).json({ error: 'ref required' });

    const { data, error } = await supabase
      .from('bookings')
      .select(`
        booking_ref, fname, lname, total_amount, fee_amount, status, created_at, attendees, checked_in_at,
        event:events(slug, name, category, city, venue, event_date, end_date, event_time, doors_time, image_class),
        items:booking_items(quantity, unit_price, subtotal, ticket_type:ticket_types(name, valid_date, description))
      `)
      .eq('booking_ref', String(ref).toUpperCase())
      .single();

    if (error || !data) return res.status(404).json({ error: 'Booking not found' });
    return res.status(200).json(data);
  }

  // POST /api/bookings — create a booking. Prices are set by the database, never by the browser.
  if (req.method === 'POST') {
    const b = req.body || {};
    const fname = clean(b.fname, 40), lname = clean(b.lname, 40);
    const phone = clean(b.phone, 20), email = clean(b.email, 120), cnic = clean(b.cnic, 20);
    const event_slug = clean(b.event_slug, 120);

    if (!event_slug || !fname || !lname || !phone || !email || !cnic || !Array.isArray(b.items) || !b.items.length) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    if (!/^03\d{2}-?\d{7}$/.test(phone)) return res.status(400).json({ error: 'Enter a Pakistani mobile number, like 0300-1234567' });
    if (!/^\d{5}-\d{7}-\d$/.test(cnic)) return res.status(400).json({ error: 'Enter your 13-digit CNIC, like 42101-1234567-1' });

    const items = b.items.slice(0, 20).map(i => ({
      ticket_type_id: clean(i.ticket_type_id, 64),
      quantity: Math.max(0, Math.min(50, parseInt(i.quantity, 10) || 0))
    }));
    const attendees = Array.isArray(b.attendees)
      ? b.attendees.slice(0, 50).map(a => ({
          name: clean(a && a.name, 60),
          gender: ['female', 'male'].includes(String(a && a.gender).toLowerCase()) ? String(a.gender).toLowerCase() : ''
        }))
      : null;

    let result = null, lastErr = null;
    // Retry on the rare chance of a duplicate reference
    for (let attempt = 0; attempt < 3 && !result; attempt++) {
      const { data, error } = await supabase.rpc('create_booking_v2', {
        p_booking_ref: generateRef(),
        p_event_slug: event_slug,
        p_fname: fname,
        p_lname: lname,
        p_phone: phone,
        p_email: email,
        p_cnic: cnic,
        p_items: items,
        p_attendees: attendees
      });
      if (error) { lastErr = error; if (!/duplicate|unique/i.test(error.message)) break; continue; }
      result = data;
    }

    if (!result) return res.status(500).json({ error: lastErr ? lastErr.message : 'Booking failed' });
    if (!result.success) return res.status(409).json({ error: result.error });

    return res.status(201).json({
      booking_ref: result.booking_ref,
      total: result.total,
      fee: result.fee,
      event_slug
    });
  }

  res.status(405).json({ error: 'Method not allowed' });
}
