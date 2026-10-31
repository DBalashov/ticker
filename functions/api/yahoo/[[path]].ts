// Cloudflare Pages Function: прокси к Yahoo Finance (у него нет CORS для браузера).
// Зеркалит dev-прокси из vite.config.ts, живёт на том же домене под /api/yahoo/*.
export const onRequestGet: PagesFunction = async ({ request, params }) => {
  const url = new URL(request.url)
  const path = Array.isArray(params.path) ? params.path.join('/') : String(params.path ?? '')
  const target = `https://query1.finance.yahoo.com/${path}${url.search}`

  const res = await fetch(target, { headers: { 'User-Agent': 'Mozilla/5.0' } })

  return new Response(res.body, {
    status: res.status,
    headers: {
      'Content-Type': res.headers.get('Content-Type') ?? 'application/json',
      'Cache-Control': 'public, max-age=30',
    },
  })
}
