// Daily stats updater. Run by GitHub Actions (Node 20+), no dependencies.
// Writes stats.json next to this file. If a site fails, its previous value is kept.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

// ---- YOUR USERNAMES (or set them as GitHub repo variables with the same names) ----
const USERS = {
  leetcode:   process.env.LEETCODE_USER   || 'Pranay0606',
  codeforces: process.env.CODEFORCES_USER || 'pannalapranay1406',
  codechef:   process.env.CODECHEF_USER   || 'pran1406',
};
const UA = 'Mozilla/5.0 (compatible; portfolio-stats-bot)';

export async function leetcode(user) {
  const res = await fetch('https://leetcode.com/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': UA, Referer: 'https://leetcode.com' },
    body: JSON.stringify({
      query: 'query($u:String!){matchedUser(username:$u){submitStatsGlobal{acSubmissionNum{difficulty count}}}}',
      variables: { u: user },
    }),
  });
  const j = await res.json();
  const all = j?.data?.matchedUser?.submitStatsGlobal?.acSubmissionNum?.find((x) => x.difficulty === 'All');
  if (!all) throw new Error('leetcode: no data');
  return all.count;
}

export async function codeforces(user) {
  const res = await fetch(`https://codeforces.com/api/user.status?handle=${encodeURIComponent(user)}`, { headers: { 'User-Agent': UA } });
  const j = await res.json();
  if (j.status !== 'OK') throw new Error('codeforces: ' + (j.comment || 'failed'));
  const solved = new Set(j.result.filter((s) => s.verdict === 'OK').map((s) => `${s.problem.contestId}-${s.problem.index}`));
  return solved.size;
}

export async function codechef(user) {
  const res = await fetch(`https://www.codechef.com/users/${encodeURIComponent(user)}`, { headers: { 'User-Agent': UA } });
  const html = await res.text();
  const m = html.match(/Total Problems Solved:\s*(?:<[^>]*>\s*)*(\d+)/i);
  if (!m) throw new Error('codechef: count not found (page layout may have changed)');
  return Number(m[1]);
}

async function main() {
  let prev = {};
  try { prev = JSON.parse(await readFile(new URL('./stats.json', import.meta.url), 'utf8')); } catch {}
  const jobs = { leetcode, codeforces, codechef };
  const next = { leetcode: prev.leetcode ?? 0, codeforces: prev.codeforces ?? 0, codechef: prev.codechef ?? 0 };
  let failed = 0;
  for (const [site, fn] of Object.entries(jobs)) {
    if (USERS[site].startsWith('YOUR_')) { console.log(`${site}: username not set, keeping ${next[site]}`); continue; }
    try { next[site] = await fn(USERS[site]); console.log(`${site}: ${next[site]}`); }
    catch (e) { failed++; console.warn(`${site}: ${e.message} (keeping ${next[site]})`); }
  }
  next.total = next.leetcode + next.codeforces + next.codechef;
  next.updatedAt = new Date().toISOString();
  await writeFile(new URL('./stats.json', import.meta.url), JSON.stringify(next, null, 2) + '\n');
  if (failed === 3) process.exit(1); // every site failed: make the run show red
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
