/**
 * Search and AI-agent data, all read from the pages at build time so prices and
 * answers live in one place:
 * - Product and FAQ JSON-LD, added to products.html and faq.html
 * - /sitemap.xml and /llms.txt
 */
import fs from 'fs';
import path from 'path';
import type {Plugin} from 'vite';

const SITE = 'https://lunexnfc.com';

const text = (html = '') =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

const pick = (html: string, re: RegExp) => re.exec(html)?.[1] ?? '';

export function readProducts(html: string) {
  return [...html.matchAll(/<article class="product-card[\s\S]*?<\/article>/g)].map(([card]) => ({
    name: text(pick(card, /class="product-name"[^>]*>([\s\S]*?)<\/h3>/)),
    description: text(pick(card, /class="product-copy"[^>]*>([\s\S]*?)<\/p>/)),
    price: Number(pick(card, /class="price-amount"[^>]*>\s*LKR ([\d,]+)/).replace(/,/g, '')),
    image: pick(card, /<img[^>]*?src="(\/[^"]+)"/),
    inStock: !/Restocking/.test(card),
  }));
}

export function readFaqs(html: string) {
  return [...html.matchAll(/class="faq-q"[^>]*><span>([\s\S]*?)<\/span>[\s\S]*?class="faq-a"><p>([\s\S]*?)<\/p>/g)].map(
    ([, q, a]) => ({question: text(q), answer: text(a)}),
  );
}

function jsonLd(file: string, html: string): object | null {
  if (file === 'products.html') {
    const products = readProducts(html);
    if (!products.length || products.some((p) => !p.name || !p.price)) {
      throw new Error('seo.ts could not read every product card in products.html');
    }
    return {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      itemListElement: products.map((p, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        item: {
          '@type': 'Product',
          name: p.name,
          description: p.description,
          ...(p.image && {image: SITE + p.image}),
          brand: {'@type': 'Brand', name: 'Lunex NFC'},
          offers: {
            '@type': 'Offer',
            url: `${SITE}/products#${p.inStock ? 'boards' : 'cards'}`,
            price: p.price,
            priceCurrency: 'LKR',
            availability: `https://schema.org/${p.inStock ? 'InStock' : 'OutOfStock'}`,
            areaServed: 'LK',
          },
        },
      })),
    };
  }
  if (file === 'faq.html') {
    const faqs = readFaqs(html);
    if (!faqs.length) throw new Error('seo.ts could not read the questions in faq.html');
    return {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqs.map((f) => ({
        '@type': 'Question',
        name: f.question,
        acceptedAnswer: {'@type': 'Answer', text: f.answer},
      })),
    };
  }
  return null;
}

export function seo(rootDir: string, include: (html: string) => string): Plugin {
  const page = (file: string) => include(fs.readFileSync(path.resolve(rootDir, file), 'utf8'));

  return {
    name: 'seo',
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        const data = jsonLd(path.basename(ctx.filename), html);
        return data
          ? [{tag: 'script', attrs: {type: 'application/ld+json'}, children: JSON.stringify(data), injectTo: 'head'}]
          : [];
      },
    },
    generateBundle() {
      const pages = fs
        .readdirSync(rootDir)
        .filter((f) => f.endsWith('.html'))
        .map((file) => {
          const html = page(file);
          return {
            url: pick(html, /rel="canonical" href="([^"]+)"/),
            title: text(pick(html, /<title>([\s\S]*?)<\/title>/)),
            description: text(pick(html, /name="description"\s+content="([^"]+)"/)),
          };
        })
        .sort((a, b) => a.url.localeCompare(b.url));
      const products = readProducts(page('products.html'));
      const faqs = readFaqs(page('faq.html'));

      const urls = pages.map((p) => `  <url><loc>${p.url}</loc></url>`).join('\n');
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
      });

      this.emitFile({
        type: 'asset',
        fileName: 'llms.txt',
        source: `# Lunex NFC

> NFC business cards, Google review boards and counter boards that open a live page the owner can edit any time. One-time price, no monthly fees. Based in Sri Lanka, delivering islandwide.

## Products

Prices are one-time, in Sri Lankan rupees.

${products.map((p) => `- ${p.name}: LKR ${p.price.toLocaleString('en-US')}, ${p.inStock ? 'in stock' : 'restocking'}. ${p.description}`).join('\n')}

## How to order

Orders are placed by the customer: press Order on ${SITE}/products, fill in the details and send the summary on WhatsApp. There is no online payment or ordering API.

- WhatsApp: https://wa.me/94729999245
- Email: lunexnfc@gmail.com

## Pages

${pages.map((p) => `- [${p.title}](${p.url}): ${p.description}`).join('\n')}

## Questions

${faqs.map((f) => `### ${f.question}\n\n${f.answer}`).join('\n\n')}
`,
      });
    },
  };
}
