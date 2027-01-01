import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import subsetFont from "subset-font";
import * as simpleIcons from "simple-icons";

const ROOT = process.cwd();
const CONFIG_PATH = path.join(ROOT, "profile", "config.json");
const DATA_PATH = path.join(ROOT, "profile", "data", "github.json");
const CARDS_DIR = path.join(ROOT, "profile", "cards");
const README_PATH = path.join(ROOT, "README.md");

const FONT_400_PATH = path.join(ROOT, "node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2");
const FONT_700_PATH = path.join(ROOT, "node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2");

const ICONS_BY_SLUG = new Map(Object.values(simpleIcons).map((i) => [i.slug, i]));

const CUSTOM_ICONS = {
  linkedin: {
    type: "stroke",
    svg: `<rect x="3" y="3" width="18" height="18" rx="3" fill="none" stroke="CURRENT" stroke-width="1.8"/><line x1="8" y1="10.5" x2="8" y2="16.5" stroke="CURRENT" stroke-width="1.8" stroke-linecap="round"/><circle cx="8" cy="7.5" r="1.1" fill="CURRENT"/><path d="M12 16.5v-3.5a2.2 2.2 0 0 1 4.4 0v3.5M12 10.5v6" fill="none" stroke="CURRENT" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  },
  mail: {
    type: "stroke",
    svg: `<rect x="3" y="5" width="18" height="14" rx="2.2" fill="none" stroke="CURRENT" stroke-width="1.8"/><path d="M4 7l8 6 8-6" fill="none" stroke="CURRENT" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  },
  default: {
    type: "stroke",
    svg: `<rect x="4" y="4" width="16" height="16" rx="3" fill="none" stroke="CURRENT" stroke-width="1.8"/><path d="M9 9l-2 3 2 3M15 9l2 3-2 3" fill="none" stroke="CURRENT" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  },
};

// 5x7 pixel font for header short name (A-Z, 0-9, space, hyphen)
const PIXEL_FONT = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
};

function esc(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function shortHash(text) {
  return crypto.createHash("sha1").update(text).digest("hex").slice(0, 7);
}

function wrapText(text, maxChars) {
  const words = text.split(/\s+/);
  const lines = [];
  let current = "";
  for (const w of words) {
    if (!current) {
      current = w;
    } else if ((current + " " + w).length <= maxChars) {
      current += " " + w;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function iconMarkup(slug, color, x, y, size) {
  const si = ICONS_BY_SLUG.get(slug);
  if (si) {
    const scale = size / 24;
    return `<g transform="translate(${x},${y}) scale(${scale.toFixed(4)})"><path d="${si.path}" fill="${color}"/></g>`;
  }
  const custom = CUSTOM_ICONS[slug] || CUSTOM_ICONS.default;
  const scale = size / 24;
  return `<g transform="translate(${x},${y}) scale(${scale.toFixed(4)})">${custom.svg.replaceAll("CURRENT", color)}</g>`;
}

function buildSampleData() {
  const rand = seededRand(20270101);
  const days = [];
  const today = new Date("2027-01-01T12:00:00Z");
  const totalDays = 52 * 7;
  for (let i = totalDays - 1; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86400000);
    const iso = d.toISOString().slice(0, 10);
    const idx = totalDays - 1 - i;
    // Create a clean realistic longest streak around days 210..231
    let level = 0;
    let count = 0;
    if (idx >= 210 && idx <= 231) {
      level = 2 + Math.floor(rand() * 3);
      count = level * 2 + 1;
    } else if (idx >= totalDays - 6) {
      level = 1 + Math.floor(rand() * 3);
      count = level * 2;
    } else {
      const r = rand();
      if (r > 0.56) {
        level = r > 0.9 ? 4 : r > 0.8 ? 3 : r > 0.68 ? 2 : 1;
        count = level * 2;
      }
    }
    days.push({ date: iso, count, level });
  }
  const total = days.reduce((s, d) => s + d.count, 0);
  return {
    isSample: true,
    stats: { commits: 342, prs: 28, issues: 19, stars: 14, repos: 6, followers: 12 },
    languages: [
      { name: "Rust", color: "#DEA584", pct: 32 },
      { name: "Python", color: "#3572A5", pct: 26 },
      { name: "Java", color: "#B07219", pct: 18 },
      { name: "Swift", color: "#F05138", pct: 14 },
      { name: "TypeScript", color: "#3178C6", pct: 10 },
    ],
    calendar: {
      total,
      currentStreak: { count: 6, start: days[days.length - 6].date, end: days[days.length - 1].date },
      longestStreak: { count: 22, start: days[210].date, end: days[231].date },
      days,
    },
  };
}

function formatDateShort(iso) {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  const months = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  return `${Number(d)} ${months[Number(m) - 1]} ${y}`;
}

class FontEmbedder {
  constructor(buf400, buf700) {
    this.buf400 = buf400;
    this.buf700 = buf700;
  }
  async cssForText(text) {
    const unique = [...new Set(text + " ")].join("");
    const [sub400, sub700] = await Promise.all([
      subsetFont(this.buf400, unique, { targetFormat: "woff2" }),
      subsetFont(this.buf700, unique, { targetFormat: "woff2" }),
    ]);
    return `
@font-face {
  font-family: 'JetBrains Mono';
  font-style: normal;
  font-weight: 400;
  src: url(data:font/woff2;base64,${sub400.toString("base64")}) format('woff2');
}
@font-face {
  font-family: 'JetBrains Mono';
  font-style: normal;
  font-weight: 700;
  src: url(data:font/woff2;base64,${sub700.toString("base64")}) format('woff2');
}`;
  }
}

function wrapSvg({ width, height, fontCss, extraCss, body, palette, radius = 16 }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">
  <style>
    ${fontCss}
    text { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; }
    ${extraCss}
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
        opacity: 1 !important;
        transform: none !important;
      }
    }
  </style>
  <rect x="0.75" y="0.75" width="${width - 1.5}" height="${height - 1.5}" rx="${radius}" fill="${palette.card}" stroke="${palette.border}" stroke-width="1.5"/>
  ${body}
</svg>
`;
}

function sampleBadge(palette, x, y) {
  return `<g transform="translate(${x},${y})">
    <rect x="0" y="0" width="94" height="22" rx="6" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
    <text x="47" y="15" text-anchor="middle" font-size="10.5" font-weight="400" fill="${palette.muted}">Sample data</text>
  </g>`;
}

// 1. HEADER CARD (1280x350) — full-width contribution grid banner (no portrait)
async function renderHeader(config, mode, fonts) {
  const p = config.palette[mode];
  const width = 1280;
  const height = 350;
  const name = config.shortName.toUpperCase().slice(0, 8);
  const textUsed = `${name} ${config.role} ${config.location} @${config.username}`;
  const fontCss = await fonts.cssForText(textUsed);

  // Full-width centered contribution grid spelling shortName in 5x7 pixel font
  const cols = 53;
  const rows = 9;
  const nSize = 18;
  const nGap = 4.5;
  const nStep = nSize + nGap;
  const gridW = cols * nStep - nGap;
  const nOriginX = Math.round((width - gridW) / 2);
  const nOriginY = 38;

  const nameCols = name.length * 6 - 1;
  const offsetCol = Math.floor((cols - nameCols) / 2);
  const offsetRow = Math.floor((rows - 7) / 2);
  const lit = new Set();
  for (let ci = 0; ci < name.length; ci++) {
    const ch = PIXEL_FONT[name[ci]] || PIXEL_FONT[" "];
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 5; c++) {
        if (ch[r][c] === "1") {
          lit.add(`${offsetCol + ci * 6 + c},${offsetRow + r}`);
        }
      }
    }
  }

  const rand = seededRand(994277);
  let nameRects = "";
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const gx = (nOriginX + c * nStep).toFixed(1);
      const gy = (nOriginY + r * nStep).toFixed(1);
      const isLit = lit.has(`${c},${r}`);
      const bgLevel = rand() > 0.74 ? 1 : 0;
      const delay = (0.3 + c * 0.032 + r * 0.025).toFixed(2);
      if (isLit) {
        nameRects += `<rect class="nsq-lit" style="animation-delay:${delay}s" x="${gx}" y="${gy}" width="${nSize}" height="${nSize}" rx="3.8" fill="${p.squares[4]}"/>`;
      } else {
        const bgDelay = (c * 0.015).toFixed(2);
        nameRects += `<rect class="nsq-bg" style="animation-delay:${bgDelay}s" x="${gx}" y="${gy}" width="${nSize}" height="${nSize}" rx="3.8" fill="${p.squares[bgLevel]}"/>`;
      }
    }
  }

  const extraCss = `
    .nsq-lit {
      transform-box: fill-box;
      transform-origin: center;
      animation: nameCycle 13s ease-in-out infinite;
    }
    .nsq-bg {
      animation: bgCycle 13s ease-in-out infinite;
    }
    @keyframes nameCycle {
      0%, 6% { fill: ${p.squares[1]}; opacity: 0.45; transform: scale(0.8); }
      18% { fill: ${p.squares[3]}; opacity: 1; transform: scale(1.06); }
      24%, 44% { fill: ${p.squares[4]}; opacity: 1; transform: scale(1); }
      52% { fill: ${mode === "dark" ? "#F7B7DF" : "#994277"}; opacity: 1; transform: scale(1.05); }
      60%, 84% { fill: ${p.squares[4]}; opacity: 1; transform: scale(1); }
      94%, 100% { fill: ${p.squares[1]}; opacity: 0.45; transform: scale(0.8); }
    }
    @keyframes bgCycle {
      0%, 8% { opacity: 0.85; }
      20%, 84% { opacity: 0.52; }
      94%, 100% { opacity: 0.85; }
    }
  `;

  const body = `
    ${nameRects}
    <text x="${width / 2}" y="280" text-anchor="middle" font-size="18.5" font-weight="700" fill="${p.text}">${esc(config.role)}</text>
    <text x="${width / 2}" y="314" text-anchor="middle" font-size="15" font-weight="400" fill="${p.muted}">@${esc(config.username)}  ·  ${esc(config.location)}</text>
  `;

  return wrapSvg({ width, height, fontCss, extraCss, body, palette: p });
}

// 2. ABOUT CARD (1280x270) — git log --graph
async function renderAbout(config, mode, fonts) {
  const p = config.palette[mode];
  const width = 1280;
  const height = 270;
  const entries = config.about.map((item) => ({
    ...item,
    hash: shortHash(item.message + item.date),
  }));
  const allText =
    "ABOUT $ git log --oneline --graph (HEAD -> main) " +
    entries.map((e) => `${e.hash} ${e.message} ${e.date}`).join(" ");
  const fontCss = await fonts.cssForText(allText);

  const startY = 92;
  const rowH = 44;
  const lineH = (entries.length - 1) * rowH;

  let rowsMarkup = "";
  entries.forEach((e, i) => {
    const y = startY + i * rowH;
    const delay = (0.35 + i * 0.42).toFixed(2);
    const headBadge =
      i === 0
        ? `<rect x="172" y="${y - 16}" width="136" height="22" rx="5" fill="${p.squares[1]}" stroke="${p.squares[3]}" stroke-width="1"/>
           <text x="240" y="${y - 1}" text-anchor="middle" font-size="12" font-weight="700" fill="${p.squares[4]}">HEAD -&gt; main</text>`
        : "";
    const msgX = i === 0 ? 324 : 172;
    rowsMarkup += `
      <g class="commit-row" style="animation-delay:${delay}s">
        <rect x="48" y="${y - 11}" width="12" height="12" rx="3" fill="${i === 0 ? p.squares[4] : p.squares[3]}"/>
        <text x="80" y="${y}" font-size="14.5" font-weight="700" fill="${p.squares[4]}">${e.hash}</text>
        ${headBadge}
        <text x="${msgX}" y="${y}" font-size="15" font-weight="400" fill="${p.text}">${esc(e.message)}</text>
        <text x="${width - 44}" y="${y}" text-anchor="end" font-size="13.5" font-weight="400" fill="${p.muted}">${esc(e.date)}</text>
      </g>
    `;
  });

  const extraCss = `
    .branch-line {
      stroke-dasharray: ${lineH};
      stroke-dashoffset: ${lineH};
      animation: drawBranch 12s ease-in-out infinite;
    }
    .commit-row {
      animation: commitCycle 12s ease-out infinite;
    }
    @keyframes drawBranch {
      0%, 5% { stroke-dashoffset: ${lineH}; }
      24%, 84% { stroke-dashoffset: 0; }
      94%, 100% { stroke-dashoffset: ${lineH}; }
    }
    @keyframes commitCycle {
      0%, 4% { opacity: 0; transform: translateX(-10px); }
      14%, 84% { opacity: 1; transform: translateX(0); }
      94%, 100% { opacity: 0; transform: translateX(-10px); }
    }
  `;

  const body = `
    <text x="44" y="42" font-size="13" font-weight="700" letter-spacing="1.8" fill="${p.muted}">ABOUT</text>
    <text x="118" y="42" font-size="13" font-weight="400" fill="${p.squares[3]}">$ git log --oneline --graph</text>
    <line class="branch-line" x1="54" y1="${startY - 5}" x2="54" y2="${startY - 5 + lineH}" stroke="${p.squares[2]}" stroke-width="2.5" stroke-linecap="round"/>
    ${rowsMarkup}
  `;

  return wrapSvg({ width, height, fontCss, extraCss, body, palette: p });
}

// 3. STACK CARD (1280x290) — 8 tiles per row
async function renderStack(config, mode, fonts) {
  const p = config.palette[mode];
  const width = 1280;
  const height = 290;
  const items = config.stack.slice(0, 16);
  const allText = "STACK TECNOLÓGICO " + items.map((i) => i.name).join(" ");
  const fontCss = await fonts.cssForText(allText);

  const cols = 8;
  const tileW = 136;
  const tileH = 92;
  const gapX = 14;
  const gapY = 14;
  const startX = Math.round((width - (cols * tileW + (cols - 1) * gapX)) / 2);
  const startY = 68;

  let tiles = "";
  items.forEach((item, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = startX + col * (tileW + gapX);
    const y = startY + row * (tileH + gapY);
    const delay = (0.15 + idx * 0.11).toFixed(2);
    tiles += `
      <g class="tile" style="animation-delay:${delay}s">
        <rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="12" fill="${p.squares[0]}" stroke="${p.border}" stroke-width="1.2"/>
        ${iconMarkup(item.icon, p.squares[4], x + tileW / 2 - 15, y + 18, 30)}
        <text x="${x + tileW / 2}" y="${y + 74}" text-anchor="middle" font-size="12.5" font-weight="400" fill="${p.text}">${esc(item.name)}</text>
      </g>
    `;
  });

  const extraCss = `
    .tile {
      transform-box: fill-box;
      transform-origin: center;
      animation: flipTile 13s ease-in-out infinite;
    }
    @keyframes flipTile {
      0%, 4% { opacity: 0; transform: scaleX(0.15); }
      14%, 84% { opacity: 1; transform: scaleX(1); }
      94%, 100% { opacity: 0; transform: scaleX(0.15); }
    }
  `;

  const body = `
    <text x="44" y="42" font-size="13" font-weight="700" letter-spacing="1.8" fill="${p.muted}">STACK TECNOLÓGICO</text>
    ${tiles}
  `;

  return wrapSvg({ width, height, fontCss, extraCss, body, palette: p });
}

// 4. STATS CARD (630x310, half-width) — stacked block towers (log scale)
async function renderStats(config, data, mode, fonts) {
  const p = config.palette[mode];
  const width = 630;
  const height = 310;
  const metrics = [
    { label: "Commits", value: data.stats.commits },
    { label: "PRs", value: data.stats.prs },
    { label: "Issues", value: data.stats.issues },
    { label: "Stars", value: data.stats.stars },
    { label: "Repos", value: data.stats.repos },
  ];
  const allText =
    "ESTADÍSTICAS Sample data " + metrics.map((m) => `${m.label} ${m.value}`).join(" ");
  const fontCss = await fonts.cssForText(allText);

  const maxLog = Math.max(...metrics.map((m) => Math.log10(m.value + 1)), 1);
  const maxBlocks = 10;
  const blockW = 54;
  const blockH = 12;
  const blockGap = 4;
  const baseY = 254;
  const colSpacing = 108;
  const startX = 68;

  let towers = "";
  metrics.forEach((m, ci) => {
    const x = startX + ci * colSpacing;
    const blocks = m.value === 0 ? 1 : Math.max(2, Math.round((Math.log10(m.value + 1) / maxLog) * maxBlocks));
    for (let b = 0; b < blocks; b++) {
      const by = baseY - (b + 1) * (blockH + blockGap);
      const shadeIdx = Math.min(4, Math.max(1, Math.ceil(((b + 1) / maxBlocks) * 4)));
      const delay = (0.2 + ci * 0.22 + b * 0.09).toFixed(2);
      towers += `<rect class="blk" style="animation-delay:${delay}s" x="${x}" y="${by}" width="${blockW}" height="${blockH}" rx="3" fill="${p.squares[shadeIdx]}"/>`;
    }
    const numY = baseY - blocks * (blockH + blockGap) - 10;
    const numDelay = (0.3 + ci * 0.22 + blocks * 0.09).toFixed(2);
    towers += `
      <text class="num" style="animation-delay:${numDelay}s" x="${x + blockW / 2}" y="${numY}" text-anchor="middle" font-size="16" font-weight="700" fill="${p.text}">${m.value}</text>
      <text x="${x + blockW / 2}" y="${baseY + 24}" text-anchor="middle" font-size="13" font-weight="400" fill="${p.muted}">${esc(m.label)}</text>
    `;
  });

  const extraCss = `
    .blk {
      animation: dropBlock 12s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
    .num {
      animation: fadeNum 12s ease-out infinite;
    }
    @keyframes dropBlock {
      0%, 4% { opacity: 0; transform: translateY(-28px); }
      14%, 84% { opacity: 1; transform: translateY(0); }
      94%, 100% { opacity: 0; transform: translateY(-16px); }
    }
    @keyframes fadeNum {
      0%, 8% { opacity: 0; }
      18%, 84% { opacity: 1; }
      94%, 100% { opacity: 0; }
    }
  `;

  const body = `
    <text x="34" y="40" font-size="13" font-weight="700" letter-spacing="1.8" fill="${p.muted}">ESTADÍSTICAS</text>
    ${data.isSample ? sampleBadge(p, width - 124, 24) : ""}
    ${towers}
  `;

  return wrapSvg({ width, height, fontCss, extraCss, body, palette: p });
}

// 5. LANGUAGES CARD (630x310, half-width) — 10x10 grid (100 squares = 1% each)
async function renderLanguages(config, data, mode, fonts) {
  const p = config.palette[mode];
  const width = 630;
  const height = 310;
  const langs = data.languages;
  const allText =
    "LENGUAJES Sample data % " + langs.map((l) => `${l.name} ${l.pct}%`).join(" ");
  const fontCss = await fonts.cssForText(allText);

  // Map each of the 100 squares to a language shade
  const langShades = [
    p.squares[4],
    p.squares[3],
    p.squares[2],
    p.squares[1],
    mode === "dark" ? "#7D5B70" : "#8F6B82",
    p.muted,
  ];
  const cells = [];
  langs.forEach((l, li) => {
    const color = langShades[li % langShades.length];
    for (let k = 0; k < l.pct && cells.length < 100; k++) {
      cells.push(color);
    }
  });
  while (cells.length < 100) cells.push(p.squares[0]);

  const sq = 17;
  const gap = 4;
  const startX = 36;
  const startY = 68;
  let gridMarkup = "";
  for (let i = 0; i < 100; i++) {
    const col = i % 10;
    const row = Math.floor(i / 10);
    const x = startX + col * (sq + gap);
    const y = startY + row * (sq + gap);
    const delay = (0.12 + i * 0.022).toFixed(2);
    gridMarkup += `<rect class="lsq" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="3.2" fill="${cells[i]}"/>`;
  }

  let legendMarkup = "";
  langs.forEach((l, li) => {
    const y = 84 + li * 36;
    const color = langShades[li % langShades.length];
    legendMarkup += `
      <rect x="284" y="${y - 12}" width="14" height="14" rx="3.5" fill="${color}"/>
      <text x="310" y="${y}" font-size="14.5" font-weight="400" fill="${p.text}">${esc(l.name)}</text>
      <text x="${width - 36}" y="${y}" text-anchor="end" font-size="14.5" font-weight="700" fill="${p.muted}">${l.pct}%</text>
    `;
  });

  const extraCss = `
    .lsq {
      transform-box: fill-box;
      transform-origin: center;
      animation: fillSq 12s ease-in-out infinite;
    }
    @keyframes fillSq {
      0%, 4% { opacity: 0.14; transform: scale(0.5); }
      14%, 84% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0.14; transform: scale(0.5); }
    }
  `;

  const body = `
    <text x="34" y="40" font-size="13" font-weight="700" letter-spacing="1.8" fill="${p.muted}">LENGUAJES</text>
    ${data.isSample ? sampleBadge(p, width - 124, 24) : ""}
    ${gridMarkup}
    ${legendMarkup}
  `;

  return wrapSvg({ width, height, fontCss, extraCss, body, palette: p });
}

// 6. STREAK CARD (1280x270) — full-year graph + longest streak lighting up
async function renderStreak(config, data, mode, fonts) {
  const p = config.palette[mode];
  const width = 1280;
  const height = 270;
  const cal = data.calendar;
  const curDates = `${formatDateShort(cal.currentStreak.start)} – ${formatDateShort(cal.currentStreak.end)}`;
  const longDates = `${formatDateShort(cal.longestStreak.start)} – ${formatDateShort(cal.longestStreak.end)}`;

  const allText = `ACTIVIDAD Y RACHA Sample data Contribuciones (último año) Racha actual Racha más larga días ${cal.total} ${cal.currentStreak.count} ${cal.longestStreak.count} ${curDates} ${longDates}`;
  const fontCss = await fonts.cssForText(allText);

  const sq = 12.5;
  const gap = 3.2;
  const step = sq + gap;
  const startX = 44;
  const startY = 74;

  const lStart = cal.longestStreak.start;
  const lEnd = cal.longestStreak.end;
  let streakStep = 0;
  let graphMarkup = "";

  const days = cal.days.slice(-364);
  days.forEach((d, idx) => {
    const week = Math.floor(idx / 7);
    const dow = idx % 7;
    const x = (startX + week * step).toFixed(1);
    const y = (startY + dow * step).toFixed(1);
    const inLongest = lStart && lEnd && d.date >= lStart && d.date <= lEnd;
    if (inLongest) {
      const delay = (0.8 + streakStep * 0.1).toFixed(2);
      streakStep += 1;
      graphMarkup += `<rect class="stq" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.6" fill="${p.squares[4]}"/>`;
    } else {
      graphMarkup += `<rect x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.6" fill="${p.squares[d.level]}"/>`;
    }
  });

  // Right-side summary metrics
  const mx = 895;
  const extraCss = `
    .stq {
      transform-box: fill-box;
      transform-origin: center;
      animation: streakGlow 13s ease-in-out infinite;
    }
    @keyframes streakGlow {
      0%, 6% { fill: ${p.squares[1]}; transform: scale(0.82); }
      18% { fill: ${mode === "dark" ? "#F7B7DF" : "#994277"}; transform: scale(1.16); }
      26%, 84% { fill: ${p.squares[4]}; transform: scale(1); }
      94%, 100% { fill: ${p.squares[1]}; transform: scale(0.82); }
    }
  `;

  const body = `
    <text x="44" y="42" font-size="13" font-weight="700" letter-spacing="1.8" fill="${p.muted}">ACTIVIDAD Y RACHA</text>
    ${data.isSample ? sampleBadge(p, width - 134, 24) : ""}
    ${graphMarkup}
    <line x1="876" y1="68" x2="876" y2="232" stroke="${p.border}" stroke-width="1.2"/>
    <text x="${mx}" y="86" font-size="12" font-weight="400" fill="${p.muted}">Contribuciones (último año)</text>
    <text x="${mx}" y="114" font-size="24" font-weight="700" fill="${p.text}">${cal.total}</text>

    <text x="${mx}" y="148" font-size="12" font-weight="400" fill="${p.muted}">Racha actual</text>
    <text x="${mx}" y="172" font-size="18" font-weight="700" fill="${p.squares[4]}">${cal.currentStreak.count} días</text>
    <text x="${mx + 105}" y="172" font-size="11.5" font-weight="400" fill="${p.muted}">${esc(curDates)}</text>

    <text x="${mx}" y="206" font-size="12" font-weight="400" fill="${p.muted}">Racha más larga</text>
    <text x="${mx}" y="230" font-size="18" font-weight="700" fill="${p.squares[4]}">${cal.longestStreak.count} días</text>
    <text x="${mx + 105}" y="230" font-size="11.5" font-weight="400" fill="${p.muted}">${esc(longDates)}</text>
  `;

  return wrapSvg({ width, height, fontCss, extraCss, body, palette: p });
}

// 7A. PROJECTS HEADING CARD (1280x82)
async function renderProjectsHeading(config, mode, fonts) {
  const p = config.palette[mode];
  const width = 1280;
  const height = 82;
  const text = "PROYECTOS DESTACADOS Selección de repositorios públicos en GitHub";
  const fontCss = await fonts.cssForText(text);

  let accent = "";
  for (let i = 0; i < 6; i++) {
    const delay = (i * 0.12).toFixed(2);
    accent += `<rect class="hsq" style="animation-delay:${delay}s" x="${width - 154 + i * 19}" y="33" width="13" height="13" rx="3" fill="${p.squares[Math.min(4, Math.floor(i / 1.4) + 1)]}"/>`;
  }

  const extraCss = `
    .hsq { animation: pulseH 12s ease-in-out infinite; }
    @keyframes pulseH {
      0%, 5% { opacity: 0.2; }
      15%, 84% { opacity: 1; }
      94%, 100% { opacity: 0.2; }
    }
  `;

  const body = `
    <text x="44" y="38" font-size="13" font-weight="700" letter-spacing="1.8" fill="${p.muted}">PROYECTOS DESTACADOS</text>
    <text x="44" y="61" font-size="14" font-weight="400" fill="${p.text}">Selección de repositorios públicos en GitHub</text>
    ${accent}
  `;

  return wrapSvg({ width, height, fontCss, extraCss, body, palette: p });
}

// 7B. PROJECT CARD (630x196, half-width)
async function renderProjectCard(config, proj, idx, mode, fonts) {
  const p = config.palette[mode];
  const width = 630;
  const height = 196;
  const lines = wrapText(proj.description, 52).slice(0, 2);
  const allText = `${proj.name} ${lines.join(" ")} ${proj.language} ${proj.tags.join(" ")} ↗`;
  const fontCss = await fonts.cssForText(allText);

  let tagsMarkup = "";
  let tx = 34;
  for (const tag of proj.tags.slice(0, 3)) {
    const tw = Math.max(54, tag.length * 8.2 + 22);
    tagsMarkup += `
      <rect x="${tx}" y="142" width="${tw.toFixed(0)}" height="24" rx="6" fill="${p.squares[0]}" stroke="${p.border}" stroke-width="1"/>
      <text x="${(tx + tw / 2).toFixed(1)}" y="158" text-anchor="middle" font-size="11.5" font-weight="400" fill="${p.muted}">${esc(tag)}</text>
    `;
    tx += tw + 8;
  }

  let cornerSquares = "";
  for (let i = 0; i < 4; i++) {
    const delay = (0.2 + idx * 0.25 + i * 0.14).toFixed(2);
    cornerSquares += `<rect class="csq" style="animation-delay:${delay}s" x="${width - 102 + i * 17}" y="28" width="12" height="12" rx="2.8" fill="${p.squares[i + 1]}"/>`;
  }

  const extraCss = `
    .csq {
      transform-box: fill-box;
      transform-origin: center;
      animation: cornerPop 12s ease-in-out infinite;
    }
    @keyframes cornerPop {
      0%, 5% { opacity: 0.15; transform: scale(0.5); }
      15%, 84% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0.15; transform: scale(0.5); }
    }
  `;

  const body = `
    ${cornerSquares}
    <text x="34" y="42" font-size="20" font-weight="700" fill="${p.text}">${esc(proj.name)}</text>
    <text x="34" y="76" font-size="14" font-weight="400" fill="${p.muted}">${esc(lines[0] || "")}</text>
    ${lines[1] ? `<text x="34" y="98" font-size="14" font-weight="400" fill="${p.muted}">${esc(lines[1])}</text>` : ""}
    <circle cx="41" cy="124" r="5" fill="${proj.languageColor || p.squares[4]}"/>
    <text x="54" y="129" font-size="13" font-weight="700" fill="${p.text}">${esc(proj.language)}</text>
    ${tagsMarkup}
  `;

  return wrapSvg({ width, height, fontCss, extraCss, body, palette: p });
}

// 8. LINK BUTTON CARD (300x92, rendered at 23% width)
async function renderLinkCard(config, link, idx, mode, fonts) {
  const p = config.palette[mode];
  const width = 300;
  const height = 92;
  const allText = `${link.label} ${link.handle}`;
  const fontCss = await fonts.cssForText(allText);

  const delay = (0.15 + idx * 0.18).toFixed(2);
  const extraCss = `
    .lbar {
      animation: linkBar 12s ease-in-out infinite;
    }
    @keyframes linkBar {
      0%, 5% { opacity: 0.25; }
      16%, 84% { opacity: 1; }
      94%, 100% { opacity: 0.25; }
    }
  `;

  const handleDisplay = link.handle.length > 26 ? link.handle.slice(0, 25) + "…" : link.handle;
  const handleFontSize = handleDisplay.length > 20 ? 10.5 : 12;

  const body = `
    <rect class="lbar" style="animation-delay:${delay}s" x="18" y="22" width="48" height="48" rx="12" fill="${p.squares[0]}" stroke="${p.squares[2]}" stroke-width="1.2"/>
    ${iconMarkup(link.icon, p.squares[4], 30, 34, 24)}
    <text x="80" y="42" font-size="15.5" font-weight="700" fill="${p.text}">${esc(link.label)}</text>
    <text x="80" y="63" font-size="${handleFontSize}" font-weight="400" fill="${p.muted}">${esc(handleDisplay)}</text>
  `;

  return wrapSvg({ width, height, fontCss, extraCss, body, palette: p, radius: 14 });
}

// 9. FOOTER CARD (1280x110) — git push origin main + square bar + Everything up-to-date
async function renderFooter(config, mode, fonts) {
  const p = config.palette[mode];
  const width = 1280;
  const height = 110;
  const text = "$ git push origin main Everything up-to-date";
  const fontCss = await fonts.cssForText(text);

  const sqCount = 24;
  const sq = 16;
  const gap = 5;
  const barX = 365;
  const barY = 47;

  let barMarkup = "";
  for (let i = 0; i < sqCount; i++) {
    const x = barX + i * (sq + gap);
    const delay = (0.3 + i * 0.08).toFixed(2);
    const shade = p.squares[Math.min(4, Math.floor((i / sqCount) * 3) + 2)];
    barMarkup += `<rect x="${x}" y="${barY}" width="${sq}" height="${sq}" rx="3.2" fill="${p.squares[0]}"/>`;
    barMarkup += `<rect class="fsq" style="animation-delay:${delay}s" x="${x}" y="${barY}" width="${sq}" height="${sq}" rx="3.2" fill="${shade}"/>`;
  }

  const extraCss = `
    .fsq {
      transform-box: fill-box;
      transform-origin: center;
      animation: fillBar 12s ease-out infinite;
    }
    .done-msg {
      animation: showDone 12s ease-out infinite;
    }
    @keyframes fillBar {
      0%, 5% { opacity: 0; transform: scale(0.4); }
      14%, 84% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.4); }
    }
    @keyframes showDone {
      0%, 24% { opacity: 0; }
      32%, 84% { opacity: 1; }
      94%, 100% { opacity: 0; }
    }
  `;

  const body = `
    <text x="44" y="61" font-size="16" font-weight="700" fill="${p.squares[4]}">$</text>
    <text x="64" y="61" font-size="16" font-weight="400" fill="${p.text}">git push origin main</text>
    ${barMarkup}
    <text class="done-msg" x="${width - 44}" y="61" text-anchor="end" font-size="15.5" font-weight="700" fill="${p.text}">Everything up-to-date</text>
  `;

  return wrapSvg({ width, height, fontCss, extraCss, body, palette: p });
}

function pictureTag(name, alt, widthAttr) {
  return `<picture><source media="(prefers-color-scheme: dark)" srcset="./profile/cards/${name}-dark.svg"><source media="(prefers-color-scheme: light)" srcset="./profile/cards/${name}-light.svg"><img src="./profile/cards/${name}-dark.svg" alt="${esc(alt)}" width="${widthAttr}"></picture>`;
}

function buildReadme(config, projects) {
  const projRows = [];
  for (let i = 0; i < projects.length; i += 2) {
    const a = projects[i];
    const b = projects[i + 1];
    const left = `<a href="${a.url}">${pictureTag(`project-${i}`, `Proyecto ${a.name}: ${a.description}`, "49%")}</a>`;
    const right = b
      ? ` <a href="${b.url}">${pictureTag(`project-${i + 1}`, `Proyecto ${b.name}: ${b.description}`, "49%")}</a>`
      : "";
    projRows.push(`<p align="center">\n  ${left}${right}\n</p>`);
  }

  const linksRow = config.links
    .map(
      (l, i) =>
        `<a href="${l.url}">${pictureTag(`link-${i}`, `${l.label}: ${l.handle}`, "23%")}</a>`
    )
    .join(" ");

  return `<p align="center">
  ${pictureTag("header", `${config.shortName} — ${config.role} (${config.location})`, "100%")}
</p>

<p align="center">
  ${pictureTag("about", `Acerca de ${config.shortName} en formato git log`, "100%")}
</p>

<p align="center">
  ${pictureTag("stack", `Stack tecnológico de ${config.shortName}`, "100%")}
</p>

<p align="center">
  ${pictureTag("stats", `Estadísticas de GitHub de ${config.username}`, "49%")}
  ${pictureTag("languages", `Lenguajes más usados por ${config.username}`, "49%")}
</p>

<p align="center">
  ${pictureTag("streak", `Calendario de contribuciones y racha de ${config.username}`, "100%")}
</p>

<p align="center">
  ${pictureTag("projects-heading", "Proyectos destacados", "100%")}
</p>

${projRows.join("\n\n")}

<p align="center">
  ${linksRow}
</p>

<p align="center">
  ${pictureTag("footer", "git push origin main — Everything up-to-date", "100%")}
</p>
`;
}

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, "utf8"));
  let data;
  try {
    data = JSON.parse(await fs.readFile(DATA_PATH, "utf8"));
  } catch {
    data = buildSampleData();
  }

  const [buf400, buf700] = await Promise.all([
    fs.readFile(FONT_400_PATH),
    fs.readFile(FONT_700_PATH),
  ]);
  const fonts = new FontEmbedder(buf400, buf700);

  const projects =
    config.projectsSource === "pinned" && data.pinnedProjects?.length > 0
      ? data.pinnedProjects.slice(0, 4)
      : config.projects;

  await fs.mkdir(CARDS_DIR, { recursive: true });

  const outputs = [];
  for (const mode of ["light", "dark"]) {
    outputs.push(["header", mode, await renderHeader(config, mode, fonts)]);
    outputs.push(["about", mode, await renderAbout(config, mode, fonts)]);
    outputs.push(["stack", mode, await renderStack(config, mode, fonts)]);
    outputs.push(["stats", mode, await renderStats(config, data, mode, fonts)]);
    outputs.push(["languages", mode, await renderLanguages(config, data, mode, fonts)]);
    outputs.push(["streak", mode, await renderStreak(config, data, mode, fonts)]);
    outputs.push(["projects-heading", mode, await renderProjectsHeading(config, mode, fonts)]);

    for (let i = 0; i < projects.length; i++) {
      outputs.push([`project-${i}`, mode, await renderProjectCard(config, projects[i], i, mode, fonts)]);
    }
    for (let i = 0; i < config.links.length; i++) {
      outputs.push([`link-${i}`, mode, await renderLinkCard(config, config.links[i], i, mode, fonts)]);
    }
    outputs.push(["footer", mode, await renderFooter(config, mode, fonts)]);
  }

  await Promise.all(
    outputs.map(([name, mode, svg]) =>
      fs.writeFile(path.join(CARDS_DIR, `${name}-${mode}.svg`), svg, "utf8")
    )
  );

  await fs.writeFile(README_PATH, buildReadme(config, projects), "utf8");
  console.log(`Rendered ${outputs.length} SVG cards (${data.isSample ? "sample data" : "live GitHub data"}) and updated README.md.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
