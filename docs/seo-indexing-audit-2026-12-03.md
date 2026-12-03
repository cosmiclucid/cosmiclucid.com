# Google indexing audit – 3 December 2026

Source: signed-in Google Search Console domain property `sc-domain:louislucid.com`. Aggregate report last updated 30 November 2026; individual URL Inspection was checked on 3 December. The sitemap was submitted and read successfully on 3 December (10 URLs).

## Observed before fixes

| Address | Google status |
| --- | --- |
| https://louislucid.com/ | Indexed |
| https://louislucid.com/production | Indexed |
| https://louislucid.com/portfolio/marketing | Indexed |
| https://louislucid.com/websites | Indexed |
| https://louislucid.com/portfolio | Indexed |
| https://www.louislucid.com/about | Indexed under www alias |
| https://louislucid.com/about | Discovered, currently not indexed; no crawl yet |
| https://louislucid.com/contact | Discovered, currently not indexed; no crawl yet |
| https://louislucid.com/portfolio/photography | Discovered, currently not indexed; no crawl yet |
| https://louislucid.com/portfolio/film | URL unknown to Google; no crawl yet |
| https://louislucid.com/portfolio/audio | URL unknown to Google; no crawl yet |
| https://louislucid.com/impressum | Indexed |
| https://louislucid.com/home | Indexed obsolete address |
| https://www.louislucid.com/ | Duplicate, user has not selected canonical |
| https://www.louislucid.com/home | Duplicate, user has not selected canonical |
| http://louislucid.com/ and http://www.louislucid.com/ | Excluded because redirected to HTTPS (expected) |

The aggregate 12 indexed URLs also include four URLs from the separate fitness website (/, /about, /contact, /method). Its /academy URL was discovered but not indexed; no changes were made to that separate application.

## Fixes

- Portfolio category cards now expose actual href links, retaining the existing click transition and supporting modified clicks.
- Shared route metadata provides self-referencing HTTPS/non-www canonicals in React and in individually generated initial HTML files.
- Each main route has its own initial title and description, so these do not depend on rendering JavaScript.
- Preferred domain redirect: www → non-www; obsolete /home → /; existing retired-service redirects also applied at HTTP level.
- Existing Google Tag Manager and separate /bevor customer-page redirect preserved.
- Main sitemap and robots.txt remain unchanged; customer review pages are excluded from the sitemap, with their existing noindex retained.

A successful live test or indexing request is not confirmation that Google has indexed a page. Google controls crawl timing and index selection.
