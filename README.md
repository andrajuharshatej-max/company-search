# Company search
Search 600 made-up companies by name, old name or company number.

- `search.js`: cleans names (drops Private/Limited/punctuation), matches each typed word with Fuse.js, ranks exact before prefix before fuzzy. A looser pass runs only if nothing matches.
- `index.html`: the page, filters and empty states.

Run locally: add `companies.csv` to this folder, then `python -m http.server` and open http://localhost:8000.

Live page: https://andrajuharshatej-max.github.io/company-search/
