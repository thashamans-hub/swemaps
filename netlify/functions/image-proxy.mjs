export async function handler(event) {
  const url = (event.queryStringParameters?.url || '').trim();
  if (!/^https?:\/\//i.test(url)) {
    return { statusCode: 400, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: 'Missing or invalid url' }) };
  }
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 12000);
    const upstream = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'SweMapsImageProxy/1.0', 'Accept': 'image/*,*/*;q=0.8' }
    });
    clearTimeout(t);
    const ct = upstream.headers.get('content-type') || 'application/octet-stream';
    const buf = new Uint8Array(await upstream.arrayBuffer());
    if (buf.byteLength > 5 * 1024 * 1024) {
      return { statusCode: 413, body: JSON.stringify({ error: 'Image too large' }) };
    }
    return {
      statusCode: upstream.status,
      headers: {
        'Content-Type': ct,
        'Cache-Control': 'public, max-age=300, s-maxage=900',
        'Access-Control-Allow-Origin': '*',
      },
      body: Buffer.from(buf).toString('base64'),
      isBase64Encoded: true,
    };
  } catch (err) {
    return { statusCode: 502, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: String(err) }) };
  }
}
