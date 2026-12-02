export default async function handler(req, res) {
  const url = String(req.query?.url || '').trim();
  if (!/^https?:\/\//i.test(url)) return res.status(400).json({ error: 'Missing or invalid url' });
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 12000);
    const upstream = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'SweMapsImageProxy/1.0', 'Accept': 'image/*,*/*;q=0.8' } });
    clearTimeout(t);
    const ct = upstream.headers.get('content-type') || 'application/octet-stream';
    const buf = Buffer.from(await upstream.arrayBuffer());
    if (buf.byteLength > 5 * 1024 * 1024) return res.status(413).json({ error: 'Image too large' });
    res.setHeader('Content-Type', ct);
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=900');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.status(upstream.status).send(buf);
  } catch (err) {
    res.status(502).json({ error: String(err) });
  }
}
