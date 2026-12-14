// npm test: 내장 Postgres(PGlite)로 API 전체를 HTTP 그대로 확인한다. 날짜는 2026-12-14로 고정.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHandler } from "../server/app.js";
import { pgliteDatabase } from "./pglite.mjs";
import { ensureReady } from "../server/db.js";
import { version as SAMPLE_VERSION } from "../server/sample-data.js";

const TODAY = "2026-12-14";
let server, base, db, cookie = "";

before(async () => {
    db = await pgliteDatabase();
    const handle = createHandler({ db, adminPassword: "test-password", secureCookie: false, today: () => TODAY });
    server = createServer(handle);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => { server.close(); await db.close(); });

async function call(method, path, body, headers = {}) {
    const res = await fetch(base + path, {
        method,
        headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers },
        body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) cookie = setCookie.split(";")[0].endsWith("=") ? "" : setCookie.split(";")[0];
    return { status: res.status, data: await res.json(), setCookie };
}
const get = (path) => call("GET", path);

test("공개: 현황과 도서 목록 (샘플 02+04+05 + 온라인 추가 학생 100·도서 100)", async () => {
    const { data: s } = await get("/summary");
    assert.deepEqual(s, { totalQty: 328, availQty: 321, loaned: 7, overdue: 2 });
    const { data: books } = await get("/books");
    assert.equal(books.pager.totalCount, 231); // 232종 중 1종은 삭제(USE_YN N)
    assert.equal(books.items.length, 15);
    assert.equal(books.pager.totalPages, 16);
    assert.equal((await get("/books?page=16")).data.items.length, 6);
    assert.equal((await get("/books?page=abc")).data.pager.page, 1);
    assert.equal((await get("/books?page=99")).data.pager.page, 16);
    assert.equal((await get("/books?keyword=" + encodeURIComponent("헤세"))).data.pager.totalCount, 3);
    assert.equal((await get("/books?keyword=853")).data.pager.totalCount, 9);
    assert.equal((await get("/books/recent")).data.length, 5);
});

test("공개: 분야(KDC)별 집계와 분야 필터", async () => {
    const { data: cats } = await get("/categories");
    assert.equal(cats.reduce((n, c) => n + c.titles, 0), 231);
    assert.equal(cats.reduce((n, c) => n + c.avail, 0), 321);
    const lit = cats.find((c) => c.cls === "8");
    const { data: books } = await get("/books?cls=8");
    assert.equal(books.cls, "8");
    assert.equal(books.pager.totalCount, lit.titles);
    assert.ok(books.items.every((b) => b.bookId.startsWith("8")));
    assert.equal((await get("/books?cls=8&keyword=" + encodeURIComponent("헤세"))).data.pager.totalCount, 3);
    assert.equal((await get("/books?cls=0&keyword=" + encodeURIComponent("헤세"))).data.pager.totalCount, 0);
    const ignored = (await get("/books?cls=88")).data;
    assert.equal(ignored.cls, "");
    assert.equal(ignored.pager.totalCount, 231);
});

test("공개 사용자는 학생·대출을 보거나 바꿀 수 없다", async () => {
    for (const path of ["/students", "/loans", "/loans/options", "/loans/recent", "/books/813-001"]) {
        assert.equal((await get(path)).status, 401, path);
    }
    assert.equal((await call("POST", "/books", { kdc: "813", title: "x", author: "y", totalQty: "1" })).status, 401);
    assert.equal((await call("POST", "/reset", {})).status, 401);
    assert.equal((await get("/session")).data.admin, false);
});

test("로그인: 틀린 비밀번호, 다른 사이트 요청, 5번 실패 잠금", async () => {
    assert.equal((await call("POST", "/login", { password: "wrong" })).status, 401);
    assert.equal((await call("POST", "/login", { password: "test-password" }, { Origin: "https://evil.example" })).status, 403);
    const form = await fetch(base + "/login", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "password=test-password" });
    assert.equal(form.status, 415);
    const forged = await fetch(base + "/students", { headers: { Cookie: "bookon_admin=9999999999999.abc" } });
    assert.equal(forged.status, 401);
    const other = { "X-Forwarded-For": "10.0.0.9" };
    for (let i = 0; i < 5; i++) assert.equal((await call("POST", "/login", { password: "nope" }, other)).status, 401);
    assert.equal((await call("POST", "/login", { password: "test-password" }, other)).status, 429);
    cookie = "";
});

test("관리자 로그인 후 학생: 팀원 4명, 대출 번호, 검색", async () => {
    const login = await call("POST", "/login", { password: "test-password" });
    assert.equal(login.status, 200);
    assert.match(login.setCookie, /HttpOnly/);
    assert.match(login.setCookie, /SameSite=Strict/);
    assert.equal((await get("/session")).data.admin, true);

    const { data } = await get("/students");
    assert.equal(data.pager.totalCount, 132); // 134명 중 이용 중지 2명
    assert.equal(data.items[0].cardNo, "2026-0134"); // 어제 일괄 등록한 100명이 맨 위
    assert.equal(data.pager.totalPages, 9);
    const team = [];
    for (const name of ["이남진", "양은준", "임규범", "박시온"]) {
        const found = (await get("/students?keyword=" + encodeURIComponent(name))).data.items;
        assert.equal(found.length, 1, name);
        team.push([found[0].cardNo, found[0].phone]);
    }
    assert.deepEqual(team, [["2026-0031", null], ["2026-0032", null], ["2026-0033", null], ["2026-0034", null]]);
    assert.equal((await get("/students?keyword=0003")).data.items[0].studentName, "김민준");
    assert.equal((await get("/students?keyword=" + encodeURIComponent("김민준"))).data.pager.totalCount, 1);
});

test("학생 등록·검증·수정", async () => {
    const bad = await call("POST", "/students", { studentName: "", phone: "0101234" });
    assert.equal(bad.status, 400);
    assert.equal(bad.data.errors.studentName, "이름을 입력하세요.");
    assert.match(bad.data.errors.phone, /형식/);
    const ok = await call("POST", "/students", { studentName: "양테스트", phone: "010-1234-5678" });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.cardNo, "2026-0135");
    const id = ok.data.studentId;
    assert.equal((await call("PUT", "/students/" + id, { studentName: "양테스트2", phone: "" })).status, 200);
    const saved = (await get("/students/" + id)).data;
    assert.equal(saved.studentName, "양테스트2");
    assert.equal(saved.phone, null);
    assert.equal((await get("/students/999999")).status, 404);
});

test("대출 규칙: 한도·정지·연체·재고 순서, 정상 대출", async () => {
    const { data: options } = await get("/loans/options");
    const byName = (name) => options.students.find((s) => s.studentName === name);
    const suah = byName("최수아"), doyun = byName("정도윤"), hayun = byName("이서연");
    assert.equal(suah.loanCount, 3);
    const due = "2026-12-28";
    const borrow = (s, bookId) => call("POST", "/loans", { studentId: String(s.studentId), bookId, dueDate: due });
    assert.equal((await borrow(suah, "813-002")).data.error, "미반납 도서가 최대 대출 권수에 도달했습니다.");
    assert.equal((await borrow(doyun, "813-002")).data.error, "연체 중인 도서를 먼저 반납하세요.");
    const penalized = options.students.find((s) => s.penalized);
    assert.ok(penalized, "샘플에 대출 정지 학생이 있어야 한다");
    assert.equal((await borrow(penalized, "813-002")).data.error, "대출 정지 기간에는 대출할 수 없습니다.");
    assert.equal((await call("POST", "/loans", { studentId: String(hayun.studentId), bookId: "813-002", dueDate: "2026-12-01" })).data.error, "반납 예정일은 오늘 이후여야 합니다.");
    assert.equal((await call("POST", "/loans", { studentId: String(hayun.studentId), bookId: "813-002", dueDate: "2026-02-30" })).data.error, "학생, 도서, 반납 예정일을 확인하세요.");

    const before = (await get("/books?keyword=813-002")).data.items[0].availQty;
    const ok = await borrow(hayun, "813-002");
    assert.equal(ok.status, 200);
    assert.equal(ok.data.message, "대출을 등록했습니다.");
    assert.equal((await get("/books?keyword=813-002")).data.items[0].availQty, before - 1);
    assert.equal((await get("/summary")).data.loaned, 8);

    // 재고가 1권뿐인 도서를 두 번 빌리면 두 번째는 재고 없음
    const single = (await get("/books?keyword=813-008")).data.items[0];
    assert.equal(single.availQty, 1);
    const others = options.students.filter((s) => !s.penalized && s.overdueCount === 0 && s.loanCount === 0).slice(0, 2);
    assert.equal((await borrow(others[0], "813-008")).status, 200);
    assert.equal((await borrow(others[1], "813-008")).data.error, "대출 가능한 재고가 없거나 이용 중지된 도서입니다.");
});

test("연체 반납: 정지 누적, 이미 반납, 탭 필터", async () => {
    const overdue = (await get("/loans?status=OVERDUE")).data;
    assert.equal(overdue.pager.totalCount, 2);
    const doyun = overdue.items.find((l) => l.studentName === "정도윤");
    assert.equal(doyun.overdueDays, 11);
    const r = await call("POST", `/loans/${doyun.loanId}/return`, {});
    assert.equal(r.data.message, "반납했습니다. 11일 연체로 대출 정지 11일이 추가됐습니다.");
    assert.equal((await call("POST", `/loans/${doyun.loanId}/return`, {})).data.message, "이미 반납된 대출입니다.");
    assert.equal((await get("/loans?status=OVERDUE")).data.pager.totalCount, 1);
    const student = (await get("/students?keyword=" + encodeURIComponent("정도윤"))).data.items[0];
    assert.equal(student.penaltyEndDate, "2026-12-25");
    assert.equal(student.penalized, true);
    assert.equal((await get("/loans?keyword=2026-0006")).data.pager.totalCount, 3);
    assert.equal((await get("/loans?status=BOGUS")).data.status, "ALL");
});

test("도서 등록·수정·삭제 규칙", async () => {
    const bad = await call("POST", "/books", { kdc: "81", title: "", author: "a".repeat(101), totalQty: "0" });
    assert.equal(bad.status, 400);
    assert.deepEqual(Object.keys(bad.data.errors).sort(), ["author", "kdc", "title", "totalQty"]);
    assert.equal(bad.data.errors.title, "도서명을 입력하세요.");
    assert.equal(bad.data.errors.author, "저자는 100자 이하로 입력하세요.");
    const ok = await call("POST", "/books", { kdc: "813", title: "<b>새 책</b>", author: "테스트", publisher: "", totalQty: "2" });
    assert.equal(ok.data.bookId, "813-068");
    const saved = (await get("/books/813-068")).data;
    assert.equal(saved.title, "<b>새 책</b>");
    assert.equal(saved.publisher, null);
    // 대출 중인 권수보다 적게 줄일 수 없다 (813-004: 3권 중 1권 대출 중)
    assert.equal((await call("PUT", "/books/813-004", { title: "불편한 편의점", author: "김호연", publisher: "나무옆의자", totalQty: "0" })).status, 400);
    const loanedBook = (await get("/books?keyword=813-002")).data.items[0];
    assert.equal((await call("DELETE", "/books/813-002", {})).data.error, "도서가 없거나 대출 중인 도서라 삭제할 수 없습니다.");
    assert.ok(loanedBook.availQty < loanedBook.totalQty);
    assert.equal((await call("DELETE", "/books/813-068", {})).status, 200);
    assert.equal((await get("/books/813-068")).status, 404);
    // 삭제한 번호는 다시 쓰지 않는다
    assert.equal((await call("POST", "/books", { kdc: "813", title: "다음 책", author: "테스트", totalQty: "1" })).data.bookId, "813-069");
});

test("미반납 학생 삭제 거부, 초기화, 로그아웃", async () => {
    const suah = (await get("/students?keyword=" + encodeURIComponent("최수아"))).data.items[0];
    assert.equal((await call("DELETE", "/students/" + suah.studentId, {})).status, 409);
    const reset = await call("POST", "/reset", {});
    assert.equal(reset.data.message, "샘플 데이터로 초기화했습니다.");
    assert.deepEqual((await get("/summary")).data, { totalQty: 328, availQty: 321, loaned: 7, overdue: 2 });
    assert.equal((await call("POST", "/students", { studentName: "초기화 뒤" })).data.cardNo, "2026-0135");
    await call("POST", "/logout", {});
    assert.equal(cookie, "");
    assert.equal((await get("/students")).status, 401);
});

test("샘플 version이 바뀌면 한 번 다시 채운다", async () => {
    await db.query("DELETE FROM tbl_loan WHERE loan_id > 11");
    await db.query("DELETE FROM tbl_student WHERE student_id > 134");
    assert.equal((await db.query("SELECT meta_value FROM tbl_meta WHERE meta_key = 'sample_version'"))[0].meta_value, SAMPLE_VERSION);
    await db.query("UPDATE tbl_meta SET meta_value = 'old' WHERE meta_key = 'sample_version'");
    await db.query("UPDATE tbl_book SET title = '바뀐 제목' WHERE book_id = '813-001'");
    await ensureReady({ query: db.query, tx: db.tx }, TODAY); // 새 인스턴스처럼
    assert.equal((await db.query("SELECT title FROM tbl_book WHERE book_id = '813-001'"))[0].title, "소년이 온다");
    assert.equal((await db.query("SELECT meta_value FROM tbl_meta WHERE meta_key = 'sample_version'"))[0].meta_value, SAMPLE_VERSION);
    // 같은 version이면 다시 채우지 않는다
    await db.query("UPDATE tbl_book SET title = '그대로' WHERE book_id = '813-001'");
    await ensureReady({ query: db.query, tx: db.tx }, TODAY);
    assert.equal((await db.query("SELECT title FROM tbl_book WHERE book_id = '813-001'"))[0].title, "그대로");
});

test("없는 주소, 허용되지 않는 메서드, 잘못된 JSON", async () => {
    assert.equal((await get("/nothing")).status, 404);
    assert.equal((await call("PATCH", "/books", {})).status, 405);
    const res = await fetch(base + "/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{bad" });
    assert.equal(res.status, 400);
});
