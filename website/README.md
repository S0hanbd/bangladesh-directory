# Thikana (ঠিকানা)

A map, search and download site for Bangladesh in Bangla and English: click a district, then an upazila, union or village, and see its offices, officers, hospitals, schools and police stations.

## Start it

1. Install [Node.js](https://nodejs.org) 24 or newer. Nothing else is needed.
2. Download [thikana-website-database.zip](https://github.com/S0hanbd/bangladesh-directory/releases/latest/download/thikana-website-database.zip) and unpack `thikana.db` into `website/data/`.
3. Run:

```
cd website
node server.mjs
```

Open http://127.0.0.1:8080. `PORT` and `HOST` change the address.

The download page also offers complete tables when they lie in `publish/tables/` next to `website/`, one folder per table; without them, use the links in the [main README](../README.md).

## What is where

| Path | What it is |
| --- | --- |
| `server.mjs` | Serves the pages, a read-only API and the exports |
| `public/` | The pages, map shapes and fonts ([Anek Bangla](public/font/OFL.txt), OFL) |
| `data/thikana.db` | The database (download it as above) |
| `test_site.py` | Clicks through the site in a browser; needs Python with Playwright |

Before you put it online, use HTTPS and a request limit in front of it (nginx or Caddy), and keep the OpenStreetMap credit on the map.
