// 업무 규칙. 과제 버전의 BookDAO·StudentDAO·LoanDAO와 각 Servlet의 검증을 Postgres로 옮겼다 (docs/contract.md).
// 모든 함수는 (db, today, input) 를 받는다. today 는 한국 기준 yyyy-MM-dd 문자열이다.
import {
    MAX_LOAN_COUNT, PAGE_SIZE, pageOf, isDate, length, text, keyword, checkText, fail,
} from "./rules.js";

const day = (column, alias) => `to_char(${column}, 'YYYY-MM-DD') AS "${alias}"`;

// ---------- 홈 ----------
export async function summary(db, today) {
    const [row] = await db.query(`
        SELECT (SELECT COALESCE(SUM(total_qty), 0)::int FROM tbl_book WHERE use_yn = 'Y') AS "totalQty",
               (SELECT COALESCE(SUM(avail_qty), 0)::int FROM tbl_book WHERE use_yn = 'Y') AS "availQty",
               (SELECT COUNT(*)::int FROM tbl_loan WHERE return_yn = 'N') AS "loaned",
               (SELECT COUNT(*)::int FROM tbl_loan WHERE return_yn = 'N' AND due_date < $1::date) AS "overdue"`, [today]);
    return row;
}

// ---------- 도서 ----------
const BOOK_COLUMNS = `book_id AS "bookId", title, author, publisher, total_qty::int AS "totalQty", avail_qty::int AS "availQty", ${day("reg_date", "regDate")}`;
const BOOK_SEARCH = `use_yn = 'Y' AND ($1::text = '' OR strpos(lower(title), lower($1::text)) > 0
                     OR strpos(lower(author), lower($1::text)) > 0 OR strpos(book_id, $1::text) > 0)
                     AND ($2::text = '' OR left(book_id, 1) = $2::text)`;
// 온라인 버전에만 있는 분야(KDC 주류) 필터: 0~9 한 자리, 그 밖의 값은 무시한다
const kdcClass = (value) => (/^[0-9]$/.test(String(value ?? "")) ? String(value) : "");

// BookDAO.search: 도서명·저자(대소문자 무시) 또는 도서 코드 일부. 등록일 최신순, 같으면 도서 코드 역순
export async function listBooks(db, today, input) {
    const k = keyword(input.keyword), cls = kdcClass(input.cls);
    const [{ n }] = await db.query(`SELECT COUNT(*)::int AS n FROM tbl_book WHERE ${BOOK_SEARCH}`, [k, cls]);
    const pager = pageOf(n, input.page);
    const items = await db.query(`SELECT ${BOOK_COLUMNS} FROM tbl_book WHERE ${BOOK_SEARCH}
                                  ORDER BY reg_date DESC, book_id DESC LIMIT $3 OFFSET $4`, [k, cls, PAGE_SIZE, pager.offset]);
    return { keyword: k, cls, items, pager };
}

// 분야(KDC 주류)별 도서 종수와 대출 가능 권수. 도서가 없는 분야는 빠진다.
export async function categories(db) {
    return db.query(`SELECT left(book_id, 1) AS cls, COUNT(*)::int AS titles, SUM(avail_qty)::int AS avail
                     FROM tbl_book WHERE use_yn = 'Y' GROUP BY left(book_id, 1) ORDER BY cls`);
}

export async function recentBooks(db) {
    return db.query(`SELECT ${BOOK_COLUMNS} FROM tbl_book WHERE use_yn = 'Y' ORDER BY reg_date DESC, book_id DESC LIMIT 5`);
}

export async function getBook(db, today, bookId) {
    const [book] = await db.query(`SELECT ${BOOK_COLUMNS} FROM tbl_book WHERE book_id = $1 AND use_yn = 'Y'`, [text(bookId)]);
    if (!book) throw fail(404, "도서를 찾을 수 없거나 이미 삭제되었습니다.");
    return book;
}

// BookServlet.validate 와 같은 검증
function readBook(input, creating) {
    const book = { title: text(input.title), author: text(input.author), publisher: text(input.publisher) };
    const kdc = text(input.kdc), quantity = text(input.totalQty), errors = {};
    if (creating && !/^[0-9]{3}$/.test(kdc)) errors.kdc = "분류번호는 숫자 3자리로 입력하세요.";
    checkText(errors, "title", book.title, "도서명", 300, true);
    checkText(errors, "author", book.author, "저자", 100, true);
    checkText(errors, "publisher", book.publisher, "출판사", 100, false);
    if (!/^[0-9]{1,3}$/.test(quantity) || Number(quantity) < 1) errors.totalQty = "보유 권수는 1~999 정수로 입력하세요.";
    if (Object.keys(errors).length) throw fail(400, "입력값을 확인하세요.", { errors });
    return { ...book, publisher: book.publisher || null, kdc, totalQty: Number(quantity) };
}

// BookDAO.insert: 같은 분류의 최대 일련번호 + 1 (삭제한 도서 번호도 다시 쓰지 않는다)
export async function createBook(db, today, input) {
    const book = readBook(input, true);
    return db.tx(async (t) => {
        await t.rows("SELECT pg_advisory_xact_lock(hashtext('bookon-book-' || $1::text))", [book.kdc]); // 같은 분류 동시 등록 방지
        const [{ serial }] = await t.rows(
            "SELECT COALESCE(MAX(substr(book_id, 5)::int), 0) + 1 AS serial FROM tbl_book WHERE substr(book_id, 1, 3) = $1", [book.kdc]);
        if (serial > 999) throw fail(400, "입력값을 확인하세요.", { errors: { kdc: "이 분류의 도서 일련번호가 모두 사용되었습니다." } });
        const bookId = book.kdc + "-" + String(serial).padStart(3, "0");
        await t.rows(`INSERT INTO tbl_book (book_id, title, author, publisher, total_qty, avail_qty, use_yn, reg_date)
                      VALUES ($1, $2, $3, $4, $5, $5, 'Y', $6)`, [bookId, book.title, book.author, book.publisher, book.totalQty, today]);
        return { bookId, message: "도서를 등록했습니다." };
    });
}

// BookDAO.update: 보유 권수는 지금 대출 중인 권수보다 적을 수 없다
export async function updateBook(db, today, bookId, input) {
    const book = readBook(input, false);
    return db.tx(async (t) => {
        const [saved] = await t.rows("SELECT total_qty::int AS total, avail_qty::int AS avail FROM tbl_book WHERE book_id = $1 AND use_yn = 'Y' FOR UPDATE", [text(bookId)]);
        const loaned = saved ? saved.total - saved.avail : 0;
        if (!saved || book.totalQty < loaned) throw fail(409, "도서가 없거나 전체 수량이 현재 대출 수량보다 적습니다.");
        await t.rows("UPDATE tbl_book SET title = $2, author = $3, publisher = $4, total_qty = $5, avail_qty = $5 - $6 WHERE book_id = $1",
            [text(bookId), book.title, book.author, book.publisher, book.totalQty, loaned]);
        return { message: "도서 정보를 수정했습니다." };
    });
}

// BookDAO.delete: 대출 중인 권이 없을 때만 (USE_YN = 'N')
export async function deleteBook(db, today, bookId) {
    const rows = await db.query("UPDATE tbl_book SET use_yn = 'N' WHERE book_id = $1 AND use_yn = 'Y' AND avail_qty = total_qty RETURNING book_id", [text(bookId)]);
    if (rows.length === 0) throw fail(409, "도서가 없거나 대출 중인 도서라 삭제할 수 없습니다.");
    return { message: "도서를 삭제했습니다." };
}

// ---------- 학생 ----------
const STUDENT_STATUS = `s.student_id AS "studentId", s.card_no AS "cardNo", s.student_name AS "studentName", s.phone,
    ${day("s.penalty_end_date", "penaltyEndDate")},
    (s.penalty_end_date IS NOT NULL AND s.penalty_end_date > $1::date) AS "penalized",
    (SELECT COUNT(*)::int FROM tbl_loan l WHERE l.student_id = s.student_id AND l.return_yn = 'N') AS "loanCount",
    (SELECT COUNT(*)::int FROM tbl_loan l WHERE l.student_id = s.student_id AND l.return_yn = 'N' AND l.due_date < $1::date) AS "overdueCount"`;
// 검색어 자리 번호(p)를 받아 조건을 만든다: 건수 쿼리는 $1, 목록 쿼리는 $2 (목록의 $1 은 오늘)
const studentSearch = (p) => `s.use_yn = 'Y' AND ($${p}::text = '' OR strpos(lower(s.student_name), lower($${p}::text)) > 0 OR strpos(s.card_no, $${p}::text) > 0)`;

// StudentDAO.search: 이름(대소문자 무시) 또는 대출 번호 일부. 등록일 최신순, 같으면 STUDENT_ID 역순
export async function listStudents(db, today, input) {
    const k = keyword(input.keyword);
    const [{ n }] = await db.query(`SELECT COUNT(*)::int AS n FROM tbl_student s WHERE ${studentSearch(1)}`, [k]);
    const pager = pageOf(n, input.page);
    const items = await db.query(`SELECT ${STUDENT_STATUS} FROM tbl_student s WHERE ${studentSearch(2)}
                                  ORDER BY s.reg_date DESC, s.student_id DESC LIMIT $3 OFFSET $4`, [today, k, PAGE_SIZE, pager.offset]);
    return { keyword: k, items, pager };
}

function positiveId(value) {
    const s = text(value);
    return /^[1-9][0-9]{0,8}$/.test(s) ? Number(s) : 0;
}

export async function getStudent(db, today, id) {
    const [student] = await db.query(`SELECT s.student_id AS "studentId", s.card_no AS "cardNo", s.student_name AS "studentName", s.phone
                                      FROM tbl_student s WHERE s.student_id = $1 AND s.use_yn = 'Y'`, [positiveId(id)]);
    if (!student) throw fail(404, "학생을 찾을 수 없거나 이미 삭제되었습니다.");
    return student;
}

// StudentServlet.validate 와 같은 검증
function readStudent(input) {
    const student = { studentName: text(input.studentName), phone: text(input.phone) }, errors = {};
    checkText(errors, "studentName", student.studentName, "이름", 30, true);
    if (student.phone) {
        if (length(student.phone) > 13) errors.phone = "연락처는 13자 이하로 입력하세요.";
        else if (!/^01[016789]-[0-9]{3,4}-[0-9]{4}$/.test(student.phone)) errors.phone = "연락처는 010-1234-5678 형식으로 입력하세요.";
    }
    if (Object.keys(errors).length) throw fail(400, "입력값을 확인하세요.", { errors });
    return { studentName: student.studentName, phone: student.phone || null };
}

// StudentDAO.insert: 대출 번호 = 등록연도-순번(STUDENT_ID 4자리)
export async function createStudent(db, today, input) {
    const student = readStudent(input);
    return db.tx(async (t) => {
        const [{ id }] = await t.rows("SELECT nextval('seq_student')::int AS id");
        const cardNo = today.slice(0, 4) + "-" + String(id).padStart(4, "0");
        await t.rows(`INSERT INTO tbl_student (student_id, card_no, student_name, phone, use_yn, reg_date, penalty_end_date)
                      VALUES ($1, $2, $3, $4, 'Y', $5, NULL)`, [id, cardNo, student.studentName, student.phone, today]);
        return { studentId: id, cardNo, message: "학생을 등록했습니다." };
    });
}

export async function updateStudent(db, today, id, input) {
    const student = readStudent(input);
    const rows = await db.query("UPDATE tbl_student SET student_name = $2, phone = $3 WHERE student_id = $1 AND use_yn = 'Y' RETURNING student_id",
        [positiveId(id), student.studentName, student.phone]);
    if (rows.length === 0) throw fail(404, "학생을 찾을 수 없거나 이미 삭제되었습니다.");
    return { message: "학생 정보를 수정했습니다." };
}

// StudentDAO.delete: 미반납 대출이 있으면 삭제하지 않는다
export async function deleteStudent(db, today, id) {
    return db.tx(async (t) => {
        const [student] = await t.rows("SELECT student_id FROM tbl_student WHERE student_id = $1 AND use_yn = 'Y' FOR UPDATE", [positiveId(id)]);
        if (!student) throw fail(404, "학생을 찾을 수 없거나 이미 삭제되었습니다.");
        const [{ open }] = await t.rows("SELECT COUNT(*)::int AS open FROM tbl_loan WHERE student_id = $1 AND return_yn = 'N'", [positiveId(id)]);
        if (open > 0) throw fail(409, "미반납 대출이 있는 학생은 삭제할 수 없습니다. 반납 처리 후 다시 시도하세요.");
        await t.rows("UPDATE tbl_student SET use_yn = 'N' WHERE student_id = $1", [positiveId(id)]);
        return { message: "학생을 삭제했습니다." };
    });
}

// ---------- 대출 ----------
const LOAN_STATUSES = ["ALL", "UNRETURNED", "OVERDUE", "RETURNED"];
const LOAN_COLUMNS = `l.loan_id AS "loanId", l.book_id AS "bookId", b.title AS "bookTitle", s.card_no AS "cardNo", s.student_name AS "studentName",
    ${day("l.loan_date", "loanDate")}, ${day("l.due_date", "dueDate")}, l.return_yn AS "returnYn", ${day("l.return_date", "returnDate")},
    (l.return_yn = 'N' AND l.due_date < $1::date) AS "overdue",
    CASE WHEN l.return_yn = 'N' AND l.due_date < $1::date THEN ($1::date - l.due_date) ELSE 0 END AS "overdueDays"`;
const LOAN_FROM = "tbl_loan l JOIN tbl_student s ON s.student_id = l.student_id JOIN tbl_book b ON b.book_id = l.book_id";
const LOAN_ORDER = "ORDER BY l.loan_date DESC, l.loan_id DESC"; // LoanDAO.findLoans

export async function listLoans(db, today, input) {
    const k = keyword(input.keyword);
    const status = LOAN_STATUSES.includes(input.status) ? input.status : "ALL";
    const where = `($2::text = 'ALL' OR ($2::text = 'UNRETURNED' AND l.return_yn = 'N')
                    OR ($2::text = 'OVERDUE' AND l.return_yn = 'N' AND l.due_date < $1::date) OR ($2::text = 'RETURNED' AND l.return_yn = 'Y'))
                   AND ($3::text = '' OR strpos(lower(s.student_name), lower($3::text)) > 0 OR strpos(s.card_no, $3::text) > 0
                    OR strpos(lower(b.title), lower($3::text)) > 0)`;
    const [{ n }] = await db.query(`SELECT COUNT(*)::int AS n FROM ${LOAN_FROM} WHERE ${where}`, [today, status, k]);
    const pager = pageOf(n, input.page);
    const items = await db.query(`SELECT ${LOAN_COLUMNS} FROM ${LOAN_FROM} WHERE ${where} ${LOAN_ORDER} LIMIT $4 OFFSET $5`,
        [today, status, k, PAGE_SIZE, pager.offset]);
    return { keyword: k, status, items, pager };
}

export async function recentLoans(db, today) {
    return db.query(`SELECT ${LOAN_COLUMNS} FROM ${LOAN_FROM} ${LOAN_ORDER} LIMIT 5`, [today]);
}

// LoanDAO.findActiveStudents / findAvailableBooks: 대출 등록 폼의 선택 목록
export async function loanOptions(db, today) {
    const students = await db.query(`SELECT ${STUDENT_STATUS} FROM tbl_student s WHERE s.use_yn = 'Y' ORDER BY s.student_id`, [today]);
    const books = await db.query(`SELECT book_id AS "bookId", title, avail_qty::int AS "availQty" FROM tbl_book
                                  WHERE use_yn = 'Y' AND avail_qty > 0 ORDER BY title COLLATE "C", book_id`);
    return { students, books, maxLoanCount: MAX_LOAN_COUNT };
}

// LoanServlet.borrow + LoanDAO.borrow: 이용 중지 → 대출 정지 → 연체 → 한도 → 재고 순서로 확인 (contract §8-2)
export async function borrow(db, today, input) {
    const sid = positiveId(input.studentId), bookId = text(input.bookId), dueDate = text(input.dueDate);
    if (!sid || !/^[0-9]{3}-[0-9]{3}$/.test(bookId) || !isDate(dueDate)) throw fail(400, "학생, 도서, 반납 예정일을 확인하세요.");
    if (dueDate < today) throw fail(400, "반납 예정일은 오늘 이후여야 합니다.");
    return db.tx(async (t) => {
        // 같은 학생의 대출을 동시에 두 번 처리하지 않도록 학생 행을 잠근다
        const [student] = await t.rows(`SELECT use_yn AS "useYn", (penalty_end_date IS NOT NULL AND penalty_end_date > $2::date) AS "penalized"
                                        FROM tbl_student WHERE student_id = $1 FOR UPDATE`, [sid, today]);
        if (!student || student.useYn !== "Y") throw fail(409, "학생이 없거나 이용 중지 상태입니다.");
        if (student.penalized) throw fail(409, "대출 정지 기간에는 대출할 수 없습니다.");
        const [open] = await t.rows(`SELECT COUNT(*)::int AS "loanCount", COUNT(*) FILTER (WHERE due_date < $2::date)::int AS "overdueCount"
                                     FROM tbl_loan WHERE student_id = $1 AND return_yn = 'N'`, [sid, today]);
        if (open.overdueCount > 0) throw fail(409, "연체 중인 도서를 먼저 반납하세요.");
        if (open.loanCount >= MAX_LOAN_COUNT) throw fail(409, "미반납 도서가 최대 대출 권수에 도달했습니다.");
        const taken = await t.rows("UPDATE tbl_book SET avail_qty = avail_qty - 1 WHERE book_id = $1 AND use_yn = 'Y' AND avail_qty > 0 RETURNING book_id", [bookId]);
        if (taken.length === 0) throw fail(409, "대출 가능한 재고가 없거나 이용 중지된 도서입니다.");
        await t.rows(`INSERT INTO tbl_loan (loan_id, student_id, book_id, loan_date, due_date, return_yn, return_date)
                      VALUES (nextval('seq_loan'), $1, $2, $3, $4, 'N', NULL)`, [sid, bookId, today, dueDate]);
        return { message: "대출을 등록했습니다." };
    });
}

// LoanDAO.returnLoan: 반납 → 재고 +1 → 연체일수만큼 대출 정지 누적 (이미 정지 중이면 그 끝에서 이어 붙인다)
export async function returnLoan(db, today, id) {
    const loanId = positiveId(id);
    return db.tx(async (t) => {
        const [loan] = await t.rows(`SELECT student_id AS "studentId", book_id AS "bookId", return_yn AS "returnYn",
                                     GREATEST($2::date - due_date, 0) AS "lateDays" FROM tbl_loan WHERE loan_id = $1 FOR UPDATE`, [loanId, today]);
        if (!loan) throw fail(404, "해당 대출 기록을 찾을 수 없습니다.");
        if (loan.returnYn === "Y") return { type: "info", message: "이미 반납된 대출입니다." };
        await t.rows("UPDATE tbl_loan SET return_yn = 'Y', return_date = $2 WHERE loan_id = $1", [loanId, today]);
        await t.rows("UPDATE tbl_book SET avail_qty = avail_qty + 1 WHERE book_id = $1", [loan.bookId]);
        const days = Number(loan.lateDays);
        if (days > 0) {
            await t.rows(`UPDATE tbl_student SET penalty_end_date = GREATEST(COALESCE(penalty_end_date, $2::date), $2::date) + $3::int
                          WHERE student_id = $1`, [loan.studentId, today, days]);
            return { type: "info", message: `반납했습니다. ${days}일 연체로 대출 정지 ${days}일이 추가됐습니다.` };
        }
        return { type: "success", message: "반납했습니다." };
    });
}
