import fs from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();
const CONFIG_PATH = path.join(ROOT, "profile", "config.json");
const DATA_DIR = path.join(ROOT, "profile", "data");
const OUT_PATH = path.join(DATA_DIR, "github.json");

const QUERY = `
query($login: String!) {
  user(login: $login) {
    followers { totalCount }
    pinnedItems(first: 4, types: REPOSITORY) {
      nodes {
        ... on Repository {
          name
          url
          description
          primaryLanguage {
            name
            color
          }
          repositoryTopics(first: 3) {
            nodes {
              topic {
                name
              }
            }
          }
        }
      }
    }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
          }
        }
      }
    }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC, orderBy: { field: UPDATED_AT, direction: DESC }) {
      totalCount
      nodes {
        name
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
  }
}
`;

const LEVEL_MAP = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
};

function computeStreaks(days) {
  let longest = { count: 0, start: null, end: null };
  let run = { count: 0, start: null, end: null };

  for (const d of days) {
    if (d.count > 0) {
      if (run.count === 0) run.start = d.date;
      run.count += 1;
      run.end = d.date;
      if (run.count >= longest.count) {
        longest = { ...run };
      }
    } else {
      run = { count: 0, start: null, end: null };
    }
  }

  // Current streak: walk backwards from today (allow today to be 0 if yesterday > 0)
  let current = { count: 0, start: null, end: null };
  let idx = days.length - 1;
  if (idx >= 0 && days[idx].count === 0) idx -= 1;
  while (idx >= 0 && days[idx].count > 0) {
    if (current.count === 0) current.end = days[idx].date;
    current.start = days[idx].date;
    current.count += 1;
    idx -= 1;
  }

  return { current, longest };
}

async function main() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    console.log("No GITHUB_TOKEN found — skipping fetch (render.mjs will use sample data).");
    return;
  }

  const config = JSON.parse(await fs.readFile(CONFIG_PATH, "utf8"));
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": `${config.username}-profile-cards`,
    },
    body: JSON.stringify({ query: QUERY, variables: { login: config.username } }),
  });

  if (!res.ok) {
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${await res.text()}`);
  }

  const payload = await res.json();
  if (payload.errors?.length) {
    throw new Error(`GitHub GraphQL errors: ${JSON.stringify(payload.errors)}`);
  }

  const user = payload.data.user;
  const cc = user.contributionsCollection;
  const repos = user.repositories.nodes;

  const days = cc.contributionCalendar.weeks.flatMap((w) =>
    w.contributionDays.map((d) => ({
      date: d.date,
      count: d.contributionCount,
      level: LEVEL_MAP[d.contributionLevel] ?? 0,
    }))
  );

  const { current, longest } = computeStreaks(days);

  const langTotals = new Map();
  let totalStars = 0;
  for (const repo of repos) {
    totalStars += repo.stargazerCount;
    for (const edge of repo.languages.edges) {
      const prev = langTotals.get(edge.node.name) || { name: edge.node.name, color: edge.node.color, size: 0 };
      prev.size += edge.size;
      langTotals.set(edge.node.name, prev);
    }
  }

  const totalLangBytes = [...langTotals.values()].reduce((s, l) => s + l.size, 0) || 1;
  const sortedLangs = [...langTotals.values()].sort((a, b) => b.size - a.size);
  const topLangs = sortedLangs.slice(0, 5);
  const otherSize = sortedLangs.slice(5).reduce((s, l) => s + l.size, 0);
  if (otherSize > 0) {
    topLangs.push({ name: "Otros", color: "#888888", size: otherSize });
  }

  // Integer percentages summing to exactly 100
  let allocated = 0;
  const languages = topLangs.map((l, idx) => {
    const pct =
      idx === topLangs.length - 1
        ? Math.max(0, 100 - allocated)
        : Math.max(1, Math.round((l.size / totalLangBytes) * 100));
    allocated += pct;
    return { name: l.name, color: l.color || "#994277", pct };
  });

  const pinnedProjects = (user.pinnedItems?.nodes || [])
    .filter((n) => n && n.name)
    .map((repo) => ({
      name: repo.name,
      url: repo.url,
      description: repo.description || "Repositorio público en GitHub.",
      language: repo.primaryLanguage?.name || "Código",
      languageColor: repo.primaryLanguage?.color || "#994277",
      tags: (repo.repositoryTopics?.nodes || []).map((t) => t.topic.name).slice(0, 3),
    }));

  const out = {
    fetchedAt: new Date().toISOString(),
    isSample: false,
    pinnedProjects,
    stats: {
      commits: cc.totalCommitContributions + cc.restrictedContributionsCount,
      prs: cc.totalPullRequestContributions,
      issues: cc.totalIssueContributions,
      stars: totalStars,
      repos: user.repositories.totalCount,
      followers: user.followers.totalCount,
    },
    languages,
    calendar: {
      total: cc.contributionCalendar.totalContributions,
      currentStreak: current,
      longestStreak: longest,
      days,
    },
  };

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(OUT_PATH, JSON.stringify(out, null, 2));
  console.log(`Fetched live GitHub data for ${config.username} -> ${OUT_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
