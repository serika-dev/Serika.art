import { MetadataRoute } from 'next';

// Crawlers that collect data for AI training. They are shut out of the whole
// site (see also /api-terms). Google-Extended and Applebot-Extended are
// training opt-outs only: Google and Apple search keep crawling as normal.
const AI_CRAWLERS = [
  'GPTBot',
  'Google-Extended',
  'Applebot-Extended',
  'ClaudeBot',
  'Claude-Web',
  'anthropic-ai',
  'CCBot',
  'Bytespider',
  'Meta-ExternalAgent',
  'FacebookBot',
  'cohere-ai',
  'cohere-training-data-crawler',
  'PerplexityBot',
  'Amazonbot',
  'Diffbot',
  'ImagesiftBot',
  'Omgilibot',
  'Timpibot',
  'AI2Bot',
  'PanguBot',
  'img2dataset',
];

// One group for every search crawler: a separate "Googlebot" group would make
// Google ignore everything under "*". /_next/static (JS/CSS) and /_next/image
// (the post images themselves) must stay crawlable for rendering and Google Images.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: AI_CRAWLERS, disallow: '/' },
      {
        userAgent: '*',
        allow: ['/', '/_next/static/', '/_next/image', '/api/v1/random/'],
        disallow: [
          '/api/',
          '/admin',
          '/settings',
          '/api-keys',
          '/login',
          '/upload',
          '/favorites',
          // Endless re-sorts and filters of the same listings (pages are noindex anyway)
          '/posts?*sort=',
          '/posts?*uploader=',
          '/*?*_rsc=',
        ],
      },
    ],
    sitemap: 'https://serika.art/sitemap.xml',
    host: 'https://serika.art',
  };
}
