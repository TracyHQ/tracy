# Rebuilding the source stand and `source/snapshot` (JA Vega j6 1.0.10)

Inputs (outside the repo): `ja-vega-j6-webroot-1.0.10.tar.gz` (sha256 `3a07fb73bac2007e7e994f761f78d13779fcddc5a0bd8421d2f998e94f208587`) and
`ja-vega-j6-database-1.0.10.sql.gz` (sha256 `3f1535d85e0b13d8fe832fbae77a3abd7ef9c1eac2f6da53fcc412d4cd0abbb2`), from `tracy_setting.json` of the release.
`$W` is any new folder outside the repository.

```bash
mkdir -p $W/webroot $W/build && tar xzf ja-vega-j6-webroot-1.0.10.tar.gz -C $W/webroot
# $W/build/Dockerfile: FROM php:8.3-apache + libzip/png/jpeg/freetype/icu/webp dev packages;
#   docker-php-ext-configure gd --with-jpeg --with-freetype --with-webp; docker-php-ext-install mysqli pdo_mysql gd zip intl; a2enmod rewrite;
#   AllowOverride All in apache2.conf
docker build -t vega-snap-php:8.3 $W/build && docker network create vega-net
docker run -d --name vega-db --network vega-net -e MARIADB_DATABASE=joomla -e MARIADB_USER=joomla -e MARIADB_PASSWORD=joomla -e MARIADB_ROOT_PASSWORD=root mariadb:11
# configuration.php: host vega-db, user/password/db joomla; sef_rewrite true; cp htaccess.txt .htaccess; mkdir tmp logs administrator/logs; chmod -R a+rwX
zcat ja-vega-j6-database-1.0.10.sql.gz | docker exec -i vega-db mariadb -ujoomla -pjoomla joomla     # prefix jd_
docker run -d --name vega-web --network vega-net -p 127.0.0.1:18082:80 -v $W/webroot:/var/www/html vega-snap-php:8.3
node ingest/from-url.mjs http://127.0.0.1:18082/ --out $W/snapshot --max-pages 160     # 140 pages, 255 assets
(cd $W/snapshot && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum)      # compare with snapshot-SHA256SUMS
```

The model comes from the Tracy WordPress skill's `scripts/ingest/joomla-dump.mjs --capture` and `from-joomla.mjs` (run from a copy with its own
`npm install`): `joomla-dump.mjs --out $W/j6 --container vega-db --web-container vega-web --db joomla --prefix jd_ --user root --password root --site-url http://127.0.0.1:18082 --capture`, then
`from-joomla.mjs $W/j6 --out $W/spec --site-url http://127.0.0.1:18082`.

A fresh crawl differs byte for byte in pages (form tokens), not in pictures, fonts, scripts or stylesheets.

The 404 page of the mirror (`nope-404/index.html`) is the rendered answer of `/nope-404` (`curl http://127.0.0.1:18082/nope-404`).
