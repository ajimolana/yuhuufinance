// Runs after `vite build` (see "build" in package.json).
// Writes a page for each popular stock, dist/stock/<SYMBOL>/index.html, with its own title,
// description and a few lines of text, so search engines can read it without running the app.
// The app replaces that text when it starts. Also writes dist/sitemap.xml.
// Names are fixed here on purpose: the build must not depend on Yahoo being reachable.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_URL, stockDescription, stockPath, stockTitle } from '../src/lib/seo.js';

const DIST = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');

const idxStock = (code, name) => ({ symbol: `${code}.JK`, name });
const usStock = (symbol, name) => ({ symbol, name });

const PAGES = [
  { symbol: '^JKSE', name: 'IHSG / IDX Composite' },
  { symbol: '^JKLQ45', name: 'IDX LQ45' },
  idxStock('BBCA', 'Bank Central Asia'),
  idxStock('BBRI', 'Bank Rakyat Indonesia'),
  idxStock('BMRI', 'Bank Mandiri'),
  idxStock('BBNI', 'Bank Negara Indonesia'),
  idxStock('BRIS', 'Bank Syariah Indonesia'),
  idxStock('ARTO', 'Bank Jago'),
  idxStock('TLKM', 'Telkom Indonesia'),
  idxStock('ISAT', 'Indosat'),
  idxStock('EXCL', 'XLSMART Telecom Sejahtera'),
  idxStock('TOWR', 'Sarana Menara Nusantara'),
  idxStock('ASII', 'Astra International'),
  idxStock('UNTR', 'United Tractors'),
  idxStock('UNVR', 'Unilever Indonesia'),
  idxStock('ICBP', 'Indofood CBP Sukses Makmur'),
  idxStock('INDF', 'Indofood Sukses Makmur'),
  idxStock('CPIN', 'Charoen Pokphand Indonesia'),
  idxStock('AMRT', 'Sumber Alfaria Trijaya'),
  idxStock('MAPI', 'Mitra Adiperkasa'),
  idxStock('HMSP', 'H.M. Sampoerna'),
  idxStock('GGRM', 'Gudang Garam'),
  idxStock('KLBF', 'Kalbe Farma'),
  idxStock('GOTO', 'GoTo Gojek Tokopedia'),
  idxStock('BUKA', 'Bukalapak.com'),
  idxStock('EMTK', 'Elang Mahkota Teknologi'),
  idxStock('ADRO', 'Alamtri Resources Indonesia'),
  idxStock('PTBA', 'Bukit Asam'),
  idxStock('ITMG', 'Indo Tambangraya Megah'),
  idxStock('ANTM', 'Aneka Tambang'),
  idxStock('INCO', 'Vale Indonesia'),
  idxStock('MDKA', 'Merdeka Copper Gold'),
  idxStock('AMMN', 'Amman Mineral Internasional'),
  idxStock('MEDC', 'Medco Energi Internasional'),
  idxStock('PGAS', 'Perusahaan Gas Negara'),
  idxStock('AKRA', 'AKR Corporindo'),
  idxStock('BRPT', 'Barito Pacific'),
  idxStock('BREN', 'Barito Renewables Energy'),
  idxStock('TPIA', 'Chandra Asri Pacific'),
  idxStock('INKP', 'Indah Kiat Pulp & Paper'),
  idxStock('SMGR', 'Semen Indonesia'),
  idxStock('JSMR', 'Jasa Marga'),
  { symbol: '^GSPC', name: 'S&P 500' },
  { symbol: '^IXIC', name: 'Nasdaq Composite' },
  { symbol: '^DJI', name: 'Dow Jones Industrial Average' },
  usStock('AAPL', 'Apple'),
  usStock('MSFT', 'Microsoft'),
  usStock('NVDA', 'NVIDIA'),
  usStock('GOOGL', 'Google / Alphabet'),
  usStock('AMZN', 'Amazon'),
  usStock('META', 'Meta Platforms'),
  usStock('TSLA', 'Tesla'),
  { symbol: 'BTC-USD', name: 'Bitcoin in US dollars' },
  { symbol: 'IDR=X', name: 'US dollar to rupiah' },
];

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Replace exactly one match, or stop the build: a silent miss would ship wrong titles. */
function swap(html, pattern, replacement, what) {
  if (!pattern.test(html)) throw new Error(`prerender: ${what} not found in dist/index.html`);
  return html.replace(pattern, replacement);
}

function stockPage(shell, { symbol, name }) {
  const url = SITE_URL + stockPath(symbol);
  const title = esc(stockTitle(symbol, name));
  const description = esc(stockDescription(symbol, name));
  let html = shell;
  html = swap(html, /<title>[^<]*<\/title>/, `<title>${title}</title>`, 'title');
  html = swap(html, /(<meta name="description" content=")[^"]*/, `$1${description}`, 'description');
  html = swap(html, /(<link rel="canonical" href=")[^"]*/, `$1${url}`, 'canonical');
  html = swap(html, /(<meta property="og:title" content=")[^"]*/, `$1${title}`, 'og:title');
  html = swap(html, /(<meta property="og:description" content=")[^"]*/, `$1${description}`, 'og:description');
  html = swap(html, /(<meta property="og:url" content=")[^"]*/, `$1${url}`, 'og:url');
  // The WebApplication data describes the site, so it stays on the home page only.
  html = swap(html, /\s*<script type="application\/ld\+json" id="site-ld">[\s\S]*?<\/script>/, '', 'JSON-LD');
  html = swap(
    html,
    /<div id="root">[\s\S]*?<\/main><\/div>/,
    `<div id="root"><main class="page prerender-stock">
      <h1 class="stock-name">${esc(name)} (${esc(symbol)}) historical prices</h1>
      <p>${description}</p>
    </main></div>`,
    'root content',
  );
  return html;
}

const shell = await readFile(join(DIST, 'index.html'), 'utf8');
for (const page of PAGES) {
  // The folder is the decoded symbol (e.g. "^JKSE"): static servers decode the address before
  // looking for the file, so /stock/%5EJKSE finds dist/stock/^JKSE/index.html.
  const dir = join(DIST, 'stock', page.symbol);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'index.html'), stockPage(shell, page));
}

const today = new Date().toISOString().slice(0, 10);
const urls = [`${SITE_URL}/`, ...PAGES.map((p) => SITE_URL + stockPath(p.symbol))];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${esc(u)}</loc><lastmod>${today}</lastmod></url>`).join('\n')}
</urlset>
`;
await writeFile(join(DIST, 'sitemap.xml'), sitemap);

console.log(`prerender: ${PAGES.length} stock pages and sitemap.xml (${urls.length} addresses)`);
