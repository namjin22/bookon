// /api/* 요청 처리: 라우팅, 관리자 로그인(세션 쿠키), 오류 응답.
// 공개 API는 개인정보가 없는 현황·도서 목록만 준다. 학생·대출과 모든 변경은 관리자만.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import * as service from "./service.js";
import { ensureReady, seed } from "./db.js";
import { AppError, seoulToday } from "./rules.js";

const COOKIE = "bookon_admin";
const SESSION_HOURS = 8;
const LOGIN_LIMIT = 5, LOGIN_WINDOW_MINUTES = 10; // IP 하나당 10분에 5번 틀리면 잠깐 막는다
const BODY_LIMIT = 16 * 1024;

const sha256 = (value) => createHash("sha256").update(value).digest();

/**
 * @param {object} options
 * @param {object|null} options.db           web/server/db.js 모양의 DB (없으면 503)
 * @param {string|undefined} options.adminPassword 관리자 비밀번호 (없으면 로그인 불가)
 * @param {boolean} options.secureCookie       HTTPS 에서만 쿠키를 보낸다
 * @param {() => string} [options.today]       테스트에서 날짜를 고정할 때
 */
export function createHandler({ db, adminPassword, secureCookie, today = () => seoulToday() }) {
    const sessionKey = adminPassword ? sha256("bookon-admin-session:" + adminPassword) : null; // 비밀번호를 바꾸면 기존 세션은 끊긴다

    function sign(payload) {
        return createHmac("sha256", sessionKey).update(payload).digest("base64url");
    }
    function isAdmin(req) {
        if (!sessionKey) return false;
        const value = readCookie(req, COOKIE);
        const [expires, signature] = (value || "").split(".");
        if (!expires || !signature || !/^[0-9]{10,15}$/.test(expires) || Number(expires) < Date.now()) return false;
        const expected = Buffer.from(sign(expires)), given = Buffer.from(signature);
        return expected.length === given.length && timingSafeEqual(expected, given);
    }
    function sessionCookie(value, maxAge) {
        return `${COOKIE}=${value}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${maxAge}` + (secureCookie ? "; Secure" : "");
    }

    async function login(req, res, body) {
        if (!sessionKey) throw new AppError(503, "관리자 비밀번호가 아직 설정되지 않았습니다. Vercel 환경 변수 ADMIN_PASSWORD를 넣고 다시 배포하세요.");
        const ip = clientIp(req);
        const [{ fails }] = await db.query(`SELECT COUNT(*)::int AS fails FROM tbl_login_fail
                                            WHERE client_ip = $1 AND fail_at > now() - make_interval(mins => $2)`, [ip, LOGIN_WINDOW_MINUTES]);
        if (fails >= LOGIN_LIMIT) throw new AppError(429, `로그인을 여러 번 실패했습니다. ${LOGIN_WINDOW_MINUTES}분 뒤에 다시 시도하세요.`);
        const password = typeof body.password === "string" ? body.password : "";
        if (!timingSafeEqual(sha256(password), sha256(adminPassword))) {
            await db.query("DELETE FROM tbl_login_fail WHERE fail_at < now() - interval '1 day'");
            await db.query("INSERT INTO tbl_login_fail (client_ip) VALUES ($1)", [ip]);
            throw new AppError(401, "비밀번호가 맞지 않습니다.");
        }
        await db.query("DELETE FROM tbl_login_fail WHERE client_ip = $1", [ip]);
        const expires = String(Date.now() + SESSION_HOURS * 3600_000);
        res.setHeader("Set-Cookie", sessionCookie(expires + "." + sign(expires), SESSION_HOURS * 3600));
        return { admin: true };
    }

    // [메서드, 경로, 처리, 관리자 전용 여부]
    const t = () => today();
    const routes = [
        ["GET", /^\/session$/, (req) => ({ admin: isAdmin(req), configured: !!sessionKey }), false],
        ["POST", /^\/login$/, (req, res, body) => login(req, res, body), false],
        ["POST", /^\/logout$/, (req, res) => { res.setHeader("Set-Cookie", sessionCookie("", 0)); return { admin: false }; }, false],

        ["GET", /^\/summary$/, () => service.summary(db, t()), false],
        ["GET", /^\/books$/, (req, res, body, q) => service.listBooks(db, t(), q), false],
        ["GET", /^\/books\/recent$/, () => service.recentBooks(db), false],
        ["GET", /^\/categories$/, () => service.categories(db), false],

        ["GET", /^\/books\/([0-9]{3}-[0-9]{3})$/, (req, res, body, q, id) => service.getBook(db, t(), id), true],
        ["POST", /^\/books$/, (req, res, body) => service.createBook(db, t(), body), true],
        ["PUT", /^\/books\/([0-9]{3}-[0-9]{3})$/, (req, res, body, q, id) => service.updateBook(db, t(), id, body), true],
        ["DELETE", /^\/books\/([0-9]{3}-[0-9]{3})$/, (req, res, body, q, id) => service.deleteBook(db, t(), id), true],

        ["GET", /^\/students$/, (req, res, body, q) => service.listStudents(db, t(), q), true],
        ["GET", /^\/students\/([0-9]+)$/, (req, res, body, q, id) => service.getStudent(db, t(), id), true],
        ["POST", /^\/students$/, (req, res, body) => service.createStudent(db, t(), body), true],
        ["PUT", /^\/students\/([0-9]+)$/, (req, res, body, q, id) => service.updateStudent(db, t(), id, body), true],
        ["DELETE", /^\/students\/([0-9]+)$/, (req, res, body, q, id) => service.deleteStudent(db, t(), id), true],

        ["GET", /^\/loans$/, (req, res, body, q) => service.listLoans(db, t(), q), true],
        ["GET", /^\/loans\/recent$/, () => service.recentLoans(db, t()), true],
        ["GET", /^\/loans\/options$/, () => service.loanOptions(db, t()), true],
        ["POST", /^\/loans$/, (req, res, body) => service.borrow(db, t(), body), true],
        ["POST", /^\/loans\/([0-9]+)\/return$/, (req, res, body, q, id) => service.returnLoan(db, t(), id), true],

        ["POST", /^\/reset$/, async () => {
            await db.tx((tx) => seed(tx, t()));
            return { message: "샘플 데이터로 초기화했습니다." };
        }, true],
    ];

    return async function handle(req, res) {
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        try {
            const url = new URL(req.url, "http://localhost");
            // vercel.json 이 /api/<경로> 를 /api?__path=<경로> 로 넘긴다. 로컬 서버는 원래 경로 그대로 온다.
            const path = "/" + (url.searchParams.get("__path") ?? url.pathname.replace(/^\/api\/?/, "")).replace(/^\/+|\/+$/g, "");
            const query = Object.fromEntries([...url.searchParams].filter(([k]) => k !== "__path"));
            const method = req.method === "HEAD" ? "GET" : req.method;

            const candidates = routes.filter(([, pattern]) => pattern.test(path));
            if (candidates.length === 0) throw new AppError(404, "없는 주소입니다.");
            const route = candidates.find(([m]) => m === method);
            if (!route) { res.setHeader("Allow", [...new Set(candidates.map(([m]) => m))].join(", ")); throw new AppError(405, "허용되지 않는 요청입니다."); }
            const [, pattern, run, adminOnly] = route;

            if (method !== "GET") checkSameOrigin(req);
            if (adminOnly && !isAdmin(req)) throw new AppError(401, "관리자 로그인이 필요합니다.");
            if (!db && path !== "/session" && path !== "/logout") throw new AppError(503, "DB가 아직 연결되지 않았습니다. Vercel에서 Postgres(Neon)를 연결하고 다시 배포하세요.", { code: "NO_DB" });
            if (db) await ensureReady(db, t());

            const body = method === "GET" ? {} : await readJson(req);
            const result = await run(req, res, body, query, ...pattern.exec(path).slice(1));
            send(res, 200, result ?? {});
        } catch (e) {
            if (e instanceof AppError) return send(res, e.status, { error: e.message, ...e.extra });
            console.error("[api]", req.method, req.url, e);
            send(res, 500, { error: "서버에서 오류가 났습니다. 잠시 뒤 다시 시도하세요." });
        }
    };
}

function send(res, status, data) {
    res.statusCode = status;
    res.end(JSON.stringify(data));
}

// 다른 사이트에서 보낸 변경 요청을 막는다 (쿠키 SameSite=Strict 와 함께)
function checkSameOrigin(req) {
    const type = String(req.headers["content-type"] || "");
    if (!type.startsWith("application/json")) throw new AppError(415, "JSON 요청만 받습니다.");
    const origin = req.headers.origin;
    if (origin) {
        const host = req.headers["x-forwarded-host"] || req.headers.host;
        let originHost = "";
        try { originHost = new URL(origin).host; } catch { /* 잘못된 Origin */ }
        if (originHost !== host) throw new AppError(403, "허용되지 않는 요청입니다.");
    }
}

async function readJson(req) {
    // Vercel 은 본문을 req.body 로 읽어 준다(잘못된 JSON 이면 읽을 때 예외). 로컬 서버는 스트림을 직접 읽는다.
    let given;
    try { given = req.body; } catch { throw new AppError(400, "요청 형식이 올바르지 않습니다."); }
    if (given !== undefined && given !== null && typeof given === "object" && !Buffer.isBuffer(given)) {
        if (Array.isArray(given)) throw new AppError(400, "요청 형식이 올바르지 않습니다.");
        return given;
    }
    let raw = "";
    if (typeof given === "string" || Buffer.isBuffer(given)) raw = String(given);
    else {
        for await (const chunk of req) {
            raw += chunk;
            if (raw.length > BODY_LIMIT) throw new AppError(413, "요청이 너무 큽니다.");
        }
    }
    if (raw.length > BODY_LIMIT) throw new AppError(413, "요청이 너무 큽니다.");
    if (raw.trim() === "") return {};
    try {
        const data = JSON.parse(raw);
        if (data && typeof data === "object" && !Array.isArray(data)) return data;
    } catch { /* 아래에서 처리 */ }
    throw new AppError(400, "요청 형식이 올바르지 않습니다.");
}

function readCookie(req, name) {
    const header = String(req.headers.cookie || "");
    for (const part of header.split(";")) {
        const i = part.indexOf("=");
        if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
    }
    return null;
}

function clientIp(req) {
    const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
    return (forwarded || req.socket?.remoteAddress || "unknown").slice(0, 64);
}
