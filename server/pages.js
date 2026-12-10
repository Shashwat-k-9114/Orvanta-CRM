// Server rendering for search engines and AI answer engines: meta tags, structured data,
// a readable text snapshot, robots.txt, sitemap.xml and llms.txt.
import { BRAND } from '../shared/brand.js';
import { pageModel, sitemapPaths } from '../shared/site.js';

export const SECURITY = {
  'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(self), microphone=(), geolocation=(self)',
};

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const jsonSafe = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

function render(template, model, site) {
  const url = site + (model.path === '/' ? '/' : model.path);
  const ld = [...model.ld];
  if (model.crumbs.length) ld.push({ '@type': 'BreadcrumbList', itemListElement: model.crumbs.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: site + p })) });
  const head = [
    `<title>${esc(model.title)}</title>`,
    `<meta name="description" content="${esc(model.description)}">`,
    `<meta name="robots" content="${model.noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1'}">`,
    ...(model.noindex ? [] : [`<link rel="canonical" href="${esc(url)}">`]),
    `<meta property="og:type" content="website">`, `<meta property="og:site_name" content="${esc(BRAND.name)}">`,
    `<meta property="og:title" content="${esc(model.title)}">`, `<meta property="og:description" content="${esc(model.description)}">`,
    `<meta property="og:url" content="${esc(url)}">`, `<meta property="og:locale" content="en_IN">`,
    `<meta property="og:image" content="${esc(`${site}/og/${model.image || 'home'}.png`)}">`, `<meta property="og:image:width" content="1200">`, `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${esc(model.title)}">`, `<meta name="twitter:card" content="summary_large_image">`,
    ...(ld.length ? [`<script type="application/ld+json">${jsonSafe({ '@context': 'https://schema.org', '@graph': ld }).replaceAll(BRAND.siteUrl, site)}</script>`] : []),
  ].join('\n');
  const body = model.blocks.map(([tag, value]) => (tag === 'ul' ? `<ul>${value.map((v) => `<li>${esc(v)}</li>`).join('')}</ul>` : `<${tag}>${esc(value)}</${tag}>`)).join('\n');
  const nav = '<nav><a href="/">Home</a> <a href="/features">Features</a> <a href="/industries">Industries</a> <a href="/pricing">Pricing</a> <a href="/contact">Contact</a></nav>';
  return template
    .replace(/<title>[\s\S]*?<\/title>/, () => head)
    .replace('<div id="root"></div>', () => `<div id="root">${body ? `<div class="snapshot">${nav}${body}</div>` : ''}</div>`);
}

const text = (body, type) => new Response(body, { headers: { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'public, max-age=300' } });

export function handlePage(request, env, template) {
  const url = new URL(request.url);
  const { pathname } = url;
  const site = (env.SITE_URL || url.origin).replace(/\/$/, '');
  if (pathname === '/robots.txt') {
    const bots = ['*', 'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended'];
    return text(`${bots.map((b) => `User-agent: ${b}\nAllow: /\nDisallow: /app\nDisallow: /api/\nDisallow: /share/\nDisallow: /f/\n`).join('\n')}\nSitemap: ${site}/sitemap.xml\n`, 'text/plain');
  }
  if (pathname === '/sitemap.xml') {
    return text(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${sitemapPaths().map((p) => `<url><loc>${site}${p}</loc></url>`).join('')}</urlset>`, 'application/xml');
  }
  if (pathname === '/llms.txt' || pathname === '/llms-full.txt') {
    const full = pathname === '/llms-full.txt';
    const pages = sitemapPaths().map(pageModel);
    const body = full
      ? pages.map((m) => `## ${m.title}\n${site}${m.path}\n\n${m.blocks.map(([t, v]) => (t === 'ul' ? v.map((x) => `- ${x}`).join('\n') : v)).join('\n')}`).join('\n\n')
      : pages.map((m) => `- [${m.title}](${site}${m.path}): ${m.description}`).join('\n');
    return text(`# ${BRAND.name}\n\n> ${BRAND.description}\n\n${body}\n`, 'text/plain');
  }
  const model = pageModel(pathname.length > 1 ? pathname.replace(/\/$/, '') : '/');
  const headers = new Headers({ 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', ...SECURITY });
  if (model.noindex) headers.set('x-robots-tag', 'noindex, nofollow');
  return new Response(render(template, model, site), { status: model.status, headers });
}
