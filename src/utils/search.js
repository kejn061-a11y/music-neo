const normalize = (s) => s.toLowerCase().replace(/[^a-zа-яё0-9\s]/gi, ' ').replace(/\s+/g, ' ').trim();
const TRANSLIT = { а:'a', б:'b', в:'v', г:'g', д:'d', е:'e', ё:'e', ж:'zh', з:'z', и:'i', й:'y', к:'k', л:'l', м:'m', н:'n', о:'o', п:'p', р:'r', с:'s', т:'t', у:'u', ф:'f', х:'h', ц:'c', ч:'ch', ш:'sh', щ:'sch', ъ:'', ы:'y', ь:'', э:'e', ю:'yu', я:'ya' };
const translit = (s) => s.split('').map(c => TRANSLIT[c] ?? c).join('');

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[m][n];
}

function similarity(query, target) {
  const q = normalize(query);
  const t = normalize(target);
  if (!q || !t) return 0;
  if (t === q) return 1;
  if (t.includes(q)) return 0.95;
  if (q.includes(t)) return 0.85;
  const qL = normalize(translit(q));
  const tL = normalize(translit(t));
  if (tL.includes(qL)) return 0.9;
  const dist = levenshtein(qL, tL);
  const maxLen = Math.max(qL.length, tL.length);
  return Math.max(0, 1 - dist / maxLen);
}

export function neoSearch(query, songs) {
  const q = normalize(query);
  if (!q) return [];
  return songs.map((song) => {
    const byTitle = similarity(q, song.title);
    const byArtist = similarity(q, song.artist) * 0.88;
    const byTags = (song.tags || []).reduce((max, tag) => Math.max(max, similarity(q, tag)), 0) * 0.7;
    const score = Math.max(byTitle, byArtist, byTags);
    return { song, score };
  }).filter((x) => x.score > 0.35).sort((a, b) => b.score - a.score).map((x) => x.song);
}
