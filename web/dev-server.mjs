// 로컬 실행: npm run dev → http://localhost:8098/ (소개), /library/ (도서관, 공개), /admin/ (관리자)
// DATABASE_URL 이 있으면 그 Postgres 를, 없으면 PGlite(내장 Postgres)를 web/.pglite 폴더에 만들어 쓴다.
// ADMIN_PASSWORD 가 없으면 로컬 전용 비밀번호 bookon-local 을 쓴다.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { createHandler } from "./server/app.js";
import { pgDatabase } from "./server/db.js";

const here = fileURLToPath(new URL(".", import.meta.url));
const dist = join(here, "dist");
const port = Number(process.env.PORT || 8098);

execFileSync(process.execPath, [join(here, "build.mjs")], { stdio: "inherit" });

async function localDatabase() {
    if (process.env.DATABASE_URL) return pgDatabase(process.env.DATABASE_URL);
    const { pgliteDatabase } = await import("./test/pglite.mjs");
    return pgliteDatabase(process.env.PGLITE_DIR ?? join(here, ".pglite"));
}

const adminPassword = process.env.ADMIN_PASSWORD || "bookon-local";
const api = createHandler({ db: await localDatabase(), adminPassword, secureCookie: false });

// vercel.json 의 headers 와 같은 보안 헤더
const vercel = JSON.parse(await readFile(join(here, "..", "vercel.json"), "utf8"));
const headers = vercel.headers.find((h) => h.source === "/(.*)").headers;
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };

createServer(async (req, res) => {
    for (const { key, value } of headers) res.setHeader(key, value);
    const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (path === "/api" || path.startsWith("/api/")) return api(req, res);
    let file = normalize(join(dist, path === "/admin" || path === "/library" ? path + "/index.html" : path.endsWith("/") ? path + "index.html" : path));
    if (!file.startsWith(dist + sep)) file = join(dist, "index.html");
    try {
        const body = await readFile(file);
        res.writeHead(200, { "Content-Type": types[extname(file)] || "application/octet-stream" });
        res.end(body);
    } catch {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Not found");
    }
}).listen(port, () => {
    console.log(`Book On 로컬 서버: http://localhost:${port}/  (관리자: /admin/, 비밀번호 ${process.env.ADMIN_PASSWORD ? "ADMIN_PASSWORD 값" : "bookon-local"})`);
});
