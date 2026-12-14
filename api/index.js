// Vercel 함수: /api/* 요청을 모두 여기서 받는다 (vercel.json 의 rewrites). 실제 처리는 web/server/app.js.
// 환경 변수: DATABASE_URL(또는 POSTGRES_URL) — Vercel 에서 Neon Postgres 를 연결하면 자동으로 들어간다.
//           ADMIN_PASSWORD — 관리자 비밀번호. 직접 넣는다.
import { createHandler } from "../web/server/app.js";
import { pgDatabase } from "../web/server/db.js";

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;

export default createHandler({
    db: url ? pgDatabase(url) : null,
    adminPassword: process.env.ADMIN_PASSWORD || undefined,
    secureCookie: true,
});
