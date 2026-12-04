# Model price table renewed before it expires on 2026-12-09

- **What:** `apps/tracy-web/src/opportunities-build/quality-prices.json` was valid until 2026-12-09, so `wo-quality-prices-expiry-guard.test.mjs` (fewer than 7 days left) turned `@tracy/web#test:ci` red on every pull request from 2026-12-02. Prices re-verified on 2026-12-04 against https://api-docs.deepseek.com/quick_start/pricing/: unchanged, peak rates kept (deepseek-flash 0.30 / 0.006 / 1.20, deepseek-v4-pro 1.32 / 0.044 / 3.96 USD per million tokens for input, cache hit, output). `verifiedAt` and `validUntil` renewed for 30 days, to 2027-01-03.
- **Who:** Hano, with Claude.
- **PR:** see the pull request that adds this file.
- **Affects:** every deployment. Without the renewal the quality model would refuse to run after 2026-12-09 (`QUALITY_PRICE_UNKNOWN`), disabling the pixel test, logo and menu photo reading. Renew again before 2027-01-03; CI goes red a week earlier.
