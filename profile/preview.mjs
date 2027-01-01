import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";

const ROOT = process.cwd();
const CONFIG = JSON.parse(await fs.readFile(path.join(ROOT, "profile", "config.json"), "utf8"));

function cardImg(name, mode, width) {
  return `<img src="/profile/cards/${name}-${mode}.svg" alt="${name}" style="width:${width};display:inline-block;vertical-align:top;">`;
}

function renderColumn(mode) {
  const projPairs = [];
  for (let i = 0; i < CONFIG.projects.length; i += 2) {
    const a = CONFIG.projects[i];
    const b = CONFIG.projects[i + 1];
    projPairs.push(`
      <div class="row pair">
        <a href="${a.url}" target="_blank">${cardImg(`project-${i}`, mode, "100%")}</a>
        ${b ? `<a href="${b.url}" target="_blank">${cardImg(`project-${i + 1}`, mode, "100%")}</a>` : ""}
      </div>
    `);
  }
  const links = CONFIG.links
    .map((l, i) => `<a href="${l.url}" target="_blank">${cardImg(`link-${i}`, mode, "100%")}</a>`)
    .join("");

  return `
    <div class="gh-readme ${mode}">
      <div class="badge-mode">${mode === "dark" ? "GitHub Dark Mode" : "GitHub Light Mode"} (896px)</div>
      <div class="row">${cardImg("header", mode, "100%")}</div>
      <div class="row">${cardImg("about", mode, "100%")}</div>
      <div class="row">${cardImg("stack", mode, "100%")}</div>
      <div class="row pair">
        ${cardImg("stats", mode, "100%")}
        ${cardImg("languages", mode, "100%")}
      </div>
      <div class="row">${cardImg("streak", mode, "100%")}</div>
      <div class="row">${cardImg("projects-heading", mode, "100%")}</div>
      ${projPairs.join("")}
      <div class="row links">${links}</div>
      <div class="row">${cardImg("footer", mode, "100%")}</div>
    </div>
  `;
}

const HTML = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Preview Perfil GitHub — ${CONFIG.username}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, sans-serif;
      background: #09060a;
      color: #f4ecf1;
      padding: 24px;
    }
    .toolbar {
      position: sticky;
      top: 12px;
      z-index: 10;
      max-width: 928px;
      margin: 0 auto 20px;
      display: flex;
      gap: 10px;
      align-items: center;
      justify-content: space-between;
      background: #1a1016;
      border: 1px solid #331628;
      padding: 10px 16px;
      border-radius: 12px;
    }
    .toolbar button {
      background: #331628;
      color: #faf2f7;
      border: 1px solid #994277;
      padding: 7px 14px;
      border-radius: 8px;
      cursor: pointer;
      font-weight: 600;
    }
    .toolbar button.active { background: #994277; }
    .gh-readme {
      max-width: 928px;
      margin: 0 auto 36px;
      padding: 16px;
      border-radius: 14px;
    }
    .gh-readme.dark { background: #0d1117; border: 1px solid #30363d; }
    .gh-readme.light { background: #ffffff; border: 1px solid #d0d7de; }
    .badge-mode {
      font-size: 12px;
      font-weight: 600;
      margin-bottom: 12px;
      opacity: 0.75;
    }
    .gh-readme.light .badge-mode { color: #24292f; }
    .row { margin-bottom: 10px; }
    .row.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .row.links { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
    a { text-decoration: none; display: block; }
  </style>
</head>
<body>
  <div class="toolbar">
    <span><strong>${CONFIG.username}</strong> — Preview local (paleta #994277 / #331628)</span>
    <div>
      <button id="btn-both" class="active" onclick="setView('both')">Ambos</button>
      <button id="btn-dark" onclick="setView('dark')">Oscuro</button>
      <button id="btn-light" onclick="setView('light')">Claro</button>
    </div>
  </div>
  <div id="view-dark">${renderColumn("dark")}</div>
  <div id="view-light">${renderColumn("light")}</div>
  <script>
    function setView(v) {
      document.getElementById('view-dark').style.display = (v === 'light') ? 'none' : 'block';
      document.getElementById('view-light').style.display = (v === 'dark') ? 'none' : 'block';
      for (const id of ['both','dark','light']) {
        document.getElementById('btn-' + id).classList.toggle('active', id === v);
      }
    }
  </script>
</body>
</html>`;

const server = http.createServer(async (req, res) => {
  try {
    const reqPath = (req.url || "/").split("?")[0];
    if (reqPath === "/" || reqPath === "/index.html") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(HTML);
      return;
    }
    const filePath = path.join(ROOT, reqPath);
    if (!filePath.startsWith(ROOT)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    const buf = await fs.readFile(filePath);
    const ext = path.extname(filePath);
    const mime = ext === ".svg" ? "image/svg+xml" : ext === ".html" ? "text/html" : "application/octet-stream";
    res.writeHead(200, { "Content-Type": mime });
    res.end(buf);
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
});

const PORT = Number(process.env.PORT || 4321);
server.listen(PORT, "127.0.0.1", () => {
  console.log(`Preview server running at http://127.0.0.1:${PORT}`);
});
