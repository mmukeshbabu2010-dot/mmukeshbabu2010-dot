import { mkdir, writeFile } from "node:fs/promises";

const username = process.env.GITHUB_USERNAME || "mmukeshbabu2010-dot";
const token = process.env.GITHUB_TOKEN;
const headers = {
  "Accept": "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
};

async function github(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { ...headers, ...options.headers } });
  if (!response.ok) throw new Error(`GitHub API ${response.status}: ${await response.text()}`);
  return response.json();
}
const esc = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const fmt = (value) => Number(value || 0).toLocaleString("en-US");
const shell = (title, subtitle, body, height) => `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="${height}" viewBox="0 0 900 ${height}" role="img" aria-label="${esc(title)}">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#10251d"/><stop offset="1" stop-color="#07130f"/></linearGradient><linearGradient id="line" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#c7f000"/><stop offset="1" stop-color="#3f8f50"/></linearGradient></defs>
<rect x="1" y="1" width="898" height="${height-2}" rx="22" fill="url(#bg)" stroke="#244b37"/>
<text x="30" y="38" fill="#d9efbd" font-family="Arial,sans-serif" font-size="22" font-weight="700">${esc(title)}</text>
<text x="30" y="59" fill="#79a58a" font-family="Arial,sans-serif" font-size="11">${esc(subtitle)}</text>
${body}
<text x="870" y="${height-17}" text-anchor="end" fill="#668775" font-family="monospace" font-size="10">LIVE DATA · ${new Date().toISOString().slice(0,10)}</text>
</svg>`;

const user = await github(`https://api.github.com/users/${username}`);
const repos = await github(`https://api.github.com/users/${username}/repos?per_page=100&type=owner&sort=updated`);
const owned = repos.filter((r) => !r.archived);
const stars = owned.reduce((sum, r) => sum + r.stargazers_count, 0);
const forks = owned.reduce((sum, r) => sum + r.forks_count, 0);
const stats = [
  ["PUBLIC REPOS", user.public_repos],
  ["FOLLOWERS", user.followers],
  ["STARS EARNED", stars],
  ["FORKS", forks],
];
const statSvg = stats.map(([label, value], i) => {
  const x = 30 + i * 215;
  return `<g><rect x="${x}" y="83" width="195" height="82" rx="13" fill="#102e22" stroke="#28543b"/><text x="${x+17}" y="108" fill="#8fb49a" font-family="Arial,sans-serif" font-size="11">${label}</text><text x="${x+17}" y="145" fill="#dfff72" font-family="Arial,sans-serif" font-size="28" font-weight="700">${fmt(value)}</text></g>`;
}).join("");
await mkdir("assets", { recursive: true });
await writeFile("assets/profile-signal.svg", shell("Profile Signal", "Public GitHub profile metrics · automatically refreshed", statSvg, 190));

const languageTotals = new Map();
for (let i = 0; i < owned.length; i += 8) {
  const batch = owned.slice(i, i + 8);
  const results = await Promise.all(batch.map(async (repo) => {
    try { return await github(repo.languages_url); } catch { return {}; }
  }));
  for (const languageMap of results) {
    for (const [name, bytes] of Object.entries(languageMap)) languageTotals.set(name, (languageTotals.get(name) || 0) + bytes);
  }
}
const palette = ["#c7f000", "#76c893", "#43aa8b", "#4d908e", "#90be6d", "#b5c99a"];
const ranked = [...languageTotals.entries()].sort((a,b) => b[1]-a[1]).slice(0,6);
const totalBytes = ranked.reduce((sum, [,bytes]) => sum + bytes, 0) || 1;
const langSvg = ranked.length ? ranked.map(([name,bytes],i) => {
  const y=91+i*23, pct=bytes/totalBytes*100, w=Math.max(4, pct*7.9);
  return `<text x="31" y="${y+11}" fill="#d6e9d9" font-family="Arial,sans-serif" font-size="13">${esc(name)}</text><rect x="190" y="${y}" width="620" height="12" rx="6" fill="#183729"/><rect x="190" y="${y}" width="${w}" height="12" rx="6" fill="${palette[i]}"/><text x="830" y="${y+11}" fill="#b6d1bd" font-family="monospace" font-size="12">${pct.toFixed(1)}%</text>`;
}).join("") : '<text x="32" y="105" fill="#b6d1bd" font-family="Arial,sans-serif" font-size="14">No public language data available yet.</text>';
await writeFile("assets/language-stack.svg", shell("Language Stack", "Most-used languages across your public repositories · by bytes", langSvg, 250));

const now = new Date();
const from = new Date(now); from.setUTCFullYear(from.getUTCFullYear()-1);
const query = `query($login:String!,$from:DateTime!,$to:DateTime!){user(login:$login){contributionsCollection(from:$from,to:$to){contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}}}`;
const graph = await github("https://api.github.com/graphql", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ query, variables: { login: username, from: from.toISOString(), to: now.toISOString() } }),
});
if (graph.errors?.length) throw new Error(graph.errors.map((e) => e.message).join("; "));
const calendar = graph.data.user.contributionsCollection.contributionCalendar;
const days = calendar.weeks.flatMap((week) => week.contributionDays);
const max = Math.max(1, ...days.map((d) => d.contributionCount));
const cell=11,gap=4,x0=31,y0=91;
const squares = days.map((day) => {
  const date = new Date(day.date+"T00:00:00Z");
  const week = Math.floor((date - new Date(days[0].date+"T00:00:00Z"))/(7*86400000));
  const weekday = (date.getUTCDay()+6)%7;
  const level = day.contributionCount===0?0:Math.min(4,Math.ceil(day.contributionCount/max*4));
  const colors=["#14291f","#234c32","#397b3e","#78a83d","#c7f000"];
  return `<rect x="${x0+week*(cell+gap)}" y="${y0+weekday*(cell+gap)}" width="${cell}" height="${cell}" rx="2" fill="${colors[level]}"><title>${day.date}: ${day.contributionCount} contributions</title></rect>`;
}).join("");
const total = `<text x="31" y="76" fill="#dfff72" font-family="Arial,sans-serif" font-size="14" font-weight="700">${fmt(calendar.totalContributions)} contributions in the last year</text>`;
const months = [];
let lastMonth = "";
days.forEach((day) => {
  const month = day.date.slice(0,7);
  if (month !== lastMonth) {
    const date = new Date(day.date+"T00:00:00Z");
    const week = Math.floor((date - new Date(days[0].date+"T00:00:00Z"))/(7*86400000));
    months.push(`<text x="${x0+week*(cell+gap)}" y="84" fill="#8fb49a" font-family="Arial,sans-serif" font-size="10">${date.toLocaleString("en-US",{month:"short",timeZone:"UTC"})}</text>`);
    lastMonth=month;
  }
});
const contributionBody = total + months.join("") + squares + '<text x="31" y="209" fill="#8fb49a" font-family="Arial,sans-serif" font-size="10">Less</text>' + ["#14291f","#234c32","#397b3e","#78a83d","#c7f000"].map((color,i)=>`<rect x="${65+i*18}" y="201" width="11" height="11" rx="2" fill="${color}"/>`).join("") + '<text x="166" y="210" fill="#8fb49a" font-family="Arial,sans-serif" font-size="10">More</text>';
await writeFile("assets/contribution-trail.svg", shell("Contribution Trail", "A year of commits, pull requests, reviews and other contributions", contributionBody, 230));
console.log("Generated profile-signal.svg, language-stack.svg and contribution-trail.svg");
