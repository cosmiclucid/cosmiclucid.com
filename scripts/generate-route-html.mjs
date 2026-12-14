import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

// Keep initial response metadata aligned with the metadata used during React navigation.
const pages = JSON.parse(await readFile('src/seo/pages.json', 'utf8'));
const template = await readFile('build/index.html', 'utf8');
const organization = JSON.parse(await readFile('src/seo/organization.json', 'utf8'));
const escape = value => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
for (const [route, meta] of Object.entries(pages)) {
  const canonical = `https://louislucid.com${route}`;
  let html = template
    .replace(/<meta property="og:title"[^>]*>/, '<meta property="og:title" content="'+escape(meta.title)+'" />')
    .replace(/<meta property="og:url"[^>]*>/, '<meta property="og:url" content="'+canonical+'" />')
    .replace(/<title>[^<]*<\/title>/, `<title>${escape(meta.title)}</title>`)
    .replace(/<meta name="description" content="[^"]*"\s*\/>/, `<meta name="description" content="${escape(meta.description)}" />`)
    .replace(/<link rel="canonical" href="[^"]*"\s*\/>/, `<link rel="canonical" href="${canonical}" />`);
  if (route === '/imprint') {
    const jsonLd = JSON.stringify(organization).replace(/</g, '\\u003c');
    html = html.replace('</head>', `<script id="company-structured-data" type="application/ld+json">${jsonLd}</script>\n</head>`);
  }
  const output = route === '/' ? 'build/index.html' : `build${route}.html`;
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, html);
}
console.log(`Generated initial HTML metadata for ${Object.keys(pages).length} routes.`);

// Replace previously deployed HTML so bookmarked addresses also work before React loads.
for (const [legacy, destination] of [['impressum', '/imprint'], ['datenschutz', '/privacy-policy']]) {
  await writeFile(`build/${legacy}.html`, `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${destination}"><link rel="canonical" href="https://louislucid.com${destination}"></head><body><a href="${destination}">Continue</a></body></html>`);
}
