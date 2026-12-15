import { defineConfig, loadEnv } from 'vite';

/*
  SEO plumbing that needs the live domain (canonical, og:url, absolute share image,
  sitemap). Set SITE_URL when building: `SITE_URL=https://example.com npm run build`,
  or put it in a .env file. Without it the page still builds, minus those tags.
*/
function seo(site) {
  const person = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: 'Benjo Delos Santos',
    alternateName: 'KowdStudio',
    jobTitle: 'Hybrid mobile developer',
    description:
      'Hybrid mobile developer in the Philippines building iOS and Android apps with Ionic, Angular, React Native and Flutter, plus the websites and backends behind them.',
    knowsAbout: ['Ionic', 'Angular', 'React Native', 'Flutter', 'Capacitor', 'Node.js', 'Firebase'],
    address: { '@type': 'PostalAddress', addressCountry: 'PH' },
    sameAs: ['https://github.com/enjineerds', 'https://www.upwork.com/freelancers/~017d71f56bf08ff493'],
  };
  if (site) person.url = `${site}/`;

  return {
    name: 'kowdstudio-seo',
    transformIndexHtml(html) {
      const urlTags = site
        ? `<link rel="canonical" href="${site}/" />\n  <meta property="og:url" content="${site}/" />`
        : '';
      const ld = `<script type="application/ld+json">${JSON.stringify(person)}</script>`;
      return html.replaceAll('__SITE__', site).replace('<!--seo-->', `${urlTags}\n  ${ld}`);
    },
    generateBundle() {
      if (!site) this.warn('SITE_URL is not set: canonical, og:url, absolute og:image and sitemap.xml are skipped. Social previews need an absolute image URL.');
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: `User-agent: *\nAllow: /\n${site ? `\nSitemap: ${site}/sitemap.xml\n` : ''}`,
      });
      if (site) {
        const day = new Date().toISOString().slice(0, 10);
        this.emitFile({
          type: 'asset',
          fileName: 'sitemap.xml',
          source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${site}/</loc><lastmod>${day}</lastmod></url>\n</urlset>\n`,
        });
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const site = (env.SITE_URL || '').trim().replace(/\/+$/, '');
  return { plugins: [seo(site)] };
});
