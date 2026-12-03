export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/api/image-proxy') {
      const target = url.searchParams.get('url');
      if (!target || !/^https?:\/\//i.test(target)) return new Response('Bad url', { status: 400 });
      const upstream = await fetch(target, { headers: { 'User-Agent': 'SweMapsProxy/1.0' } });
      const headers = new Headers(upstream.headers);
      headers.set('Access-Control-Allow-Origin', '*');
      headers.set('Cache-Control', 'public, max-age=120');
      return new Response(upstream.body, { status: upstream.status, headers });
    }
    return new Response('SweMaps worker', { status: 200 });
  }
};
