import http from "node:http";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, rm, stat, readFile } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const PORT = Number(process.env.PORT || 8787);
const YTDLP = process.env.YTDLP || "yt-dlp";
const PUBLIC = path.join(import.meta.dirname, "..", "public");
const HOSTS = ["instagram.com", "tiktok.com", "pinterest.com", "pin.it", "facebook.com", "fb.watch", "x.com", "twitter.com", "snapchat.com"];
const MAX_JOBS = 3, TTL = 10 * 60_000;
const files = new Map(), hits = new Map();
let jobs = 0;

function validate(raw) {
  try {
    const u = new URL(raw);
    const h = u.hostname.toLowerCase();
    if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
    if (h === "snapchat.com" || h === "www.snapchat.com") {
      // yt-dlp's Spotlight extractor expects /spotlight/<id>; Snapchat share links
      // commonly arrive as /@username/spotlight/<id>. Keep /t/<id> short links
      // intact so yt-dlp can follow Snapchat's own redirect.
      const spotlight = u.pathname.match(/^\/@[^/]+\/spotlight\/([^/]+)\/?$/i);
      if (spotlight) {
        u.hostname = "www.snapchat.com";
        u.pathname = `/spotlight/${spotlight[1]}`;
      } else if (!/^\/spotlight\/[^/]+\/?$/i.test(u.pathname) && !/^\/t\/[^/]+\/?$/i.test(u.pathname)) {
        return null;
      }
      return u.href;
    }
    return HOSTS.some(d => h === d || h.endsWith("." + d)) ? u.href : null;
  } catch { return null; }
}

// Public videos only: no cookies or logins. Skips the stamped TikTok copy.
function download(url, dir) {
  const clean = "[format_note!*=?watermarked]";
  // "generic" stays enabled so short links (e.g. pin.it) can redirect to their real extractor;
  // validate() already restricts url to the 5 trusted hosts before it ever reaches here.
  const args = ["--ignore-config", "--no-playlist", "--no-progress", "--use-extractors", "default",
    "--js-runtimes", "node", "--max-filesize", "300M", "--match-filters", "!is_live & duration<=?1800",
    "-f", `bv*${clean}+ba/b${clean}`, "-S", "res:1080,vcodec:h264,ext", "--merge-output-format", "mp4",
    "-o", path.join(dir, "%(title).60B [%(id)s].%(ext)s"), "--", url];
  return new Promise((resolve, reject) => {
    const p = spawn(YTDLP, args, { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", d => (err = (err + d).slice(-4000)));
    const timer = setTimeout(() => p.kill("SIGKILL"), 4 * 60_000);
    p.on("error", e => { clearTimeout(timer); reject(e); });
    p.on("close", code => { clearTimeout(timer); code === 0 ? resolve() : reject(new Error(err || "failed")); });
  });
}

function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

function limited(req) {
  // The last forwarded entry is the one added by the host's proxy.
  const ip = req.headers["x-forwarded-for"]?.split(",").pop().trim() || req.socket.remoteAddress;
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < 60_000);
  list.push(now); hits.set(ip, list);
  return list.length > 6;
}

async function resolve(req, res) {
  let body = "";
  for await (const c of req) { body += c; if (body.length > 8000) return send(res, 413, { error: "Request too large." }); }
  let url;
  try { url = validate(JSON.parse(body).url); } catch {}
  if (!url) return send(res, 400, { error: "Enter a valid HTTPS link from Instagram, TikTok, Pinterest, Facebook, X or Snapchat Spotlight." });
  if (limited(req)) return send(res, 429, { error: "Too many requests. Wait a minute and try again." });
  if (jobs >= MAX_JOBS) return send(res, 503, { error: "The server is busy. Try again shortly." });
  jobs++;
  let dir;
  try {
    dir = await mkdtemp(path.join(tmpdir(), "saveit-"));
    await download(url, dir);
    const name = (await readdir(dir)).find(f => /\.(mp4|webm|mkv|mov)$/i.test(f));
    if (!name) throw new Error("No video produced (too long, too large, live or not a video)");
    const id = randomUUID();
    files.set(id, { path: path.join(dir, name), name, dir });
    setTimeout(() => { files.delete(id); rm(dir, { recursive: true, force: true }); }, TTL).unref();
    send(res, 200, { downloadUrl: `/api/file/${id}`, previewUrl: `/api/preview/${id}`, filename: name });
  } catch (e) {
    console.error("Download failed:", e.message);
    if (dir) rm(dir, { recursive: true, force: true });
    send(res, 502, { error: "Couldn't download this video. It may be private, need a login, be too long or large, or the platform blocked the server." });
  } finally { jobs--; }
}

const STATIC = { "/": ["index.html", "text/html"], "/app.js": ["app.js", "text/javascript"] };

http.createServer(async (req, res) => {
  try {
    const route = req.url.split("?")[0];
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Frame-Options", "DENY");
    // Public, no-login API: any site may call it, so reflect whatever origin asked.
    if (req.headers.origin) res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
    if (req.method === "OPTIONS") {
      res.setHeader("Access-Control-Allow-Methods", "POST, GET");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      res.writeHead(204); return res.end();
    }
    if (req.method === "POST" && route === "/api/resolve") return await resolve(req, res);
    if (req.method === "GET" && route === "/api/health") return send(res, 200, { ok: true });
    const preview = (req.method === "GET" || req.method === "HEAD") && route.startsWith("/api/preview/") && files.get(route.slice(13));
    if (preview) {
      const { size } = await stat(preview.path);
      const ext = path.extname(preview.name).toLowerCase();
      const types = { ".mp4": "video/mp4", ".m4v": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime", ".mkv": "video/x-matroska" };
      const headers = { "Content-Type": types[ext] || "application/octet-stream", "Accept-Ranges": "bytes",
        "Content-Disposition": "inline", "Cache-Control": "no-store" };
      const range = req.headers.range;
      if (req.method === "HEAD") { res.writeHead(200, { ...headers, "Content-Length": size }); return res.end(); }
      if (range) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (!match || (!match[1] && !match[2])) {
          res.writeHead(416, { ...headers, "Content-Range": `bytes */${size}` }); return res.end();
        }
        let start, end;
        if (!match[1]) { const suffix = Number(match[2]); start = Math.max(0, size - suffix); end = size - 1; }
        else { start = Number(match[1]); end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1; }
        if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= size || end < start) {
          res.writeHead(416, { ...headers, "Content-Range": `bytes */${size}` }); return res.end();
        }
        res.writeHead(206, { ...headers, "Content-Length": end - start + 1, "Content-Range": `bytes ${start}-${end}/${size}` });
        return createReadStream(preview.path, { start, end }).on("error", () => res.destroy()).pipe(res);
      }
      res.writeHead(200, { ...headers, "Content-Length": size });
      return createReadStream(preview.path).on("error", () => res.destroy()).pipe(res);
    }
    const f = req.method === "GET" && route.startsWith("/api/file/") && files.get(route.slice(10));
    if (f) {
      const { size } = await stat(f.path);
      res.writeHead(200, { "Content-Type": "application/octet-stream", "Content-Length": size,
        "Content-Disposition": `attachment; filename="video${path.extname(f.name)}"; filename*=UTF-8''${encodeURIComponent(f.name).replace(/['()*]/g, "_")}` });
      return createReadStream(f.path).on("error", () => res.destroy()).pipe(res);
    }
    if (req.method === "GET" && Object.hasOwn(STATIC, route)) {
      const [name, type] = STATIC[route];
      res.writeHead(200, { "Content-Type": `${type}; charset=utf-8` });
      return res.end(await readFile(path.join(PUBLIC, name)));
    }
    send(res, 404, { error: "Not found." });
  } catch (e) {
    console.error(e.message);
    if (!res.headersSent) send(res, 500, { error: "Something went wrong." });
  }
}).listen(PORT, () => console.log(`SaveIt running on http://localhost:${PORT}`));
