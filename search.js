// Search logic, kept apart from the page so it can be tested on its own.
const SUFFIX = new Set(['private','pvt','limited','ltd','llp']);
const tokens = s => (s||'').toLowerCase().replace(/&/g,' and ')
  .replace(/[^a-z0-9]+/g,' ').split(' ').filter(w => w && !SUFFIX.has(w));

function buildIndex(rows, Fuse){
  const docs = rows.map(r => {
    const n = tokens(r.name), o = tokens(r.old_name);
    // the joined form lets "bluepeakinfra" match "Bluepeak Infra"
    return { r, n: [...n, n.join('')], o: o.length ? [...o, o.join('')] : [], num: r.company_number.toLowerCase() };
  });
  const opts = { includeScore:true, includeMatches:true, ignoreLocation:true, ignoreFieldNorm:true };
  return {
    docs,
    words: new Fuse(docs, { ...opts, threshold:0.34, keys:['n','o'] }),
    nums: new Fuse(docs, { ...opts, threshold:0.2, keys:['num'] }),
    loose: new Fuse(docs, { ...opts, threshold:0.45, keys:['n','o'] })
  };
}

function search(index, query){
  const strict = run(index, query, index.words);
  return strict.length ? strict : run(index, query, index.loose).map(h => ({ r:h.r, close:true }));
}
function run(index, query, fuse){
  const compact = query.toLowerCase().replace(/[^a-z0-9]/g,'');
  // company numbers look like U63241UP2023PTC100000
  if (/^[a-z]\d{3,}/.test(compact)){
    const exact = index.docs.filter(d => d.num.startsWith(compact));
    if (exact.length) return exact.map(d => ({ r:d.r, close:false }));
    return index.nums.search(compact.slice(0,21)).slice(0,5).map(x => ({ r:x.item.r, close:true }));
  }
  let q = tokens(query).slice(0,8).map(t => t.slice(0,30));
  if (!q.length) return [];
  let total = null;
  for (const t of q){
    // each entry is [score in current name, score in old name]
    const found = new Map();
    if (t.length < 3){ // too short for fuzzy matching: word start only
      for (const d of index.docs){
        const n = d.n.some(w => w.startsWith(t)), o = d.o.some(w => w.startsWith(t));
        if (n || o) found.set(d, [n ? 0.01 : Infinity, o ? 0.05 : Infinity]);
      }
    } else {
      for (const x of fuse.search(t)){
        const d = x.item;
        const score = (words, penalty) =>
          words.includes(t) ? 0 : words.some(w => w.startsWith(t)) ? 0.01 : x.score + penalty;
        const hit = key => x.matches.some(m => m.key === key);
        found.set(d, [hit('n') ? score(d.n, 0.02) : Infinity, hit('o') ? score(d.o, 0.02) + 0.03 : Infinity]);
      }
    }
    // every typed word must match
    if (total === null) total = found;
    else for (const [d,[n,o]] of total){
      const f = found.get(d);
      f ? total.set(d, [n + f[0], o + f[1]]) : total.delete(d);
    }
  }
  // all words must match within one name, not split across current and old
  return [...total].map(([d,[n,o]]) => ({ d, s: Math.min(n,o) / q.length }))
    .filter(x => x.s !== Infinity)
    .sort((a,b) => a.s - b.s
      || a.d.n.length - b.d.n.length
      || (b.d.r.status === 'Active') - (a.d.r.status === 'Active')
      || a.d.r.name.localeCompare(b.d.r.name))
    .map(x => ({ r:x.d.r, close: x.s > 0.1 }));
}
if (typeof module !== 'undefined') module.exports = { buildIndex, search, tokens };
