// Postgres 연결, 테이블 만들기, 샘플 데이터 넣기.
// 테이블과 제약은 sql/01_create_tables.sql(Oracle)을 Postgres 문법으로 옮긴 것이다.
import sample, { version as SAMPLE_VERSION } from "./sample-data.js";
import { addDays } from "./rules.js";

// 서비스 코드는 이 모양의 객체만 쓴다: query(sql, params) → rows, tx(async t => …), t.rows / t.exec
export function pgDatabase(connectionString) {
    let pool;
    const getPool = async () => {
        if (!pool) {
            const { default: pg } = await import("pg");
            pool = new pg.Pool({ connectionString, max: 3, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 8_000 });
            pool.on("error", (e) => console.error("[db] idle client error", e.message));
        }
        return pool;
    };
    return {
        async query(sql, params) {
            return (await (await getPool()).query(sql, params)).rows;
        },
        async tx(fn) {
            const client = await (await getPool()).connect();
            try {
                await client.query("BEGIN");
                const result = await fn({
                    rows: async (sql, params) => (await client.query(sql, params)).rows,
                    exec: (sql) => client.query(sql),
                });
                await client.query("COMMIT");
                return result;
            } catch (e) {
                await client.query("ROLLBACK").catch(() => {});
                throw e;
            } finally {
                client.release();
            }
        },
    };
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS tbl_meta (
    meta_key   VARCHAR(30) PRIMARY KEY,
    meta_value VARCHAR(100) NOT NULL
);
CREATE SEQUENCE IF NOT EXISTS seq_student START WITH 1 INCREMENT BY 1 NO CYCLE;
CREATE SEQUENCE IF NOT EXISTS seq_loan    START WITH 1 INCREMENT BY 1 NO CYCLE;
CREATE TABLE IF NOT EXISTS tbl_book (
    book_id    VARCHAR(7)   NOT NULL,
    title      VARCHAR(300) NOT NULL,
    author     VARCHAR(100) NOT NULL,
    publisher  VARCHAR(100),
    total_qty  SMALLINT     NOT NULL DEFAULT 1,
    avail_qty  SMALLINT     NOT NULL,
    use_yn     CHAR(1)      NOT NULL DEFAULT 'Y',
    reg_date   DATE         NOT NULL,
    CONSTRAINT pk_book        PRIMARY KEY (book_id),
    CONSTRAINT ck_book_id     CHECK (book_id ~ '^[0-9]{3}-[0-9]{3}$'),
    CONSTRAINT ck_book_total  CHECK (total_qty BETWEEN 1 AND 999),
    CONSTRAINT ck_book_avail  CHECK (avail_qty BETWEEN 0 AND total_qty),
    CONSTRAINT ck_book_use_yn CHECK (use_yn IN ('Y', 'N'))
);
CREATE TABLE IF NOT EXISTS tbl_student (
    student_id       INTEGER     NOT NULL,
    card_no          VARCHAR(11) NOT NULL,
    student_name     VARCHAR(30) NOT NULL,
    phone            VARCHAR(13),
    use_yn           CHAR(1)     NOT NULL DEFAULT 'Y',
    reg_date         DATE        NOT NULL,
    penalty_end_date DATE,
    CONSTRAINT pk_student         PRIMARY KEY (student_id),
    CONSTRAINT uq_student_card_no UNIQUE (card_no),
    CONSTRAINT ck_student_card_no CHECK (card_no ~ '^[0-9]{4}-[0-9]{4,6}$'),
    CONSTRAINT ck_student_use_yn  CHECK (use_yn IN ('Y', 'N'))
);
CREATE TABLE IF NOT EXISTS tbl_loan (
    loan_id     INTEGER    NOT NULL,
    student_id  INTEGER    NOT NULL,
    book_id     VARCHAR(7) NOT NULL,
    loan_date   DATE       NOT NULL,
    due_date    DATE       NOT NULL,
    return_yn   CHAR(1)    NOT NULL DEFAULT 'N',
    return_date DATE,
    CONSTRAINT pk_loan             PRIMARY KEY (loan_id),
    CONSTRAINT fk_loan_student     FOREIGN KEY (student_id) REFERENCES tbl_student (student_id),
    CONSTRAINT fk_loan_book        FOREIGN KEY (book_id)    REFERENCES tbl_book (book_id),
    CONSTRAINT ck_loan_due         CHECK (due_date >= loan_date),
    CONSTRAINT ck_loan_return_yn   CHECK (return_yn IN ('Y', 'N')),
    CONSTRAINT ck_loan_return      CHECK ((return_yn = 'N' AND return_date IS NULL) OR (return_yn = 'Y' AND return_date IS NOT NULL)),
    CONSTRAINT ck_loan_return_date CHECK (return_date IS NULL OR return_date >= loan_date)
);
CREATE INDEX IF NOT EXISTS ix_loan_student ON tbl_loan (student_id);
CREATE INDEX IF NOT EXISTS ix_loan_book    ON tbl_loan (book_id);
CREATE INDEX IF NOT EXISTS ix_loan_open    ON tbl_loan (due_date) WHERE return_yn = 'N';
CREATE TABLE IF NOT EXISTS tbl_login_fail (
    client_ip VARCHAR(64) NOT NULL,
    fail_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_login_fail ON tbl_login_fail (client_ip, fail_at);
`;

const SETUP_LOCK = 7340211; // 여러 함수 인스턴스가 동시에 처음 뜰 때 한 번만 만들도록

// 테이블이 없으면 만들고, 샘플을 넣은 적이 없거나 sample-data.js의 version이 바뀌었으면 샘플로 (다시) 채운다.
// 인스턴스마다 한 번만 돈다.
const prepared = new WeakMap();
export function ensureReady(db, today) {
    if (!prepared.has(db)) {
        const job = db.tx(async (t) => {
            await t.rows("SELECT pg_advisory_xact_lock($1)", [SETUP_LOCK]);
            await t.exec(SCHEMA);
            const seeded = await t.rows("SELECT meta_value FROM tbl_meta WHERE meta_key = 'sample_version'");
            if (seeded.length === 0 || seeded[0].meta_value !== SAMPLE_VERSION) await seed(t, today);
        });
        prepared.set(db, job);
        job.catch(() => prepared.delete(db)); // 실패하면 다음 요청에서 다시 시도
    }
    return prepared.get(db);
}

// 모든 데이터를 지우고 샘플로 다시 채운다 (날짜는 today 기준). 트랜잭션 안에서 부른다.
export async function seed(t, today) {
    const d = (n) => addDays(today, n);
    await t.exec("TRUNCATE tbl_loan, tbl_student, tbl_book");

    const students = sample.students.map((s, i) => {
        const id = i + 1, reg = d(s.reg);
        return [id, reg.slice(0, 4) + "-" + String(id).padStart(4, "0"), s.name, s.phone, s.useYn, reg, s.penalty == null ? null : d(s.penalty)];
    });
    await insertMany(t, "tbl_student (student_id, card_no, student_name, phone, use_yn, reg_date, penalty_end_date)", students);
    await insertMany(t, "tbl_book (book_id, title, author, publisher, total_qty, avail_qty, use_yn, reg_date)",
        sample.books.map((b) => [b.bookId, b.title, b.author, b.publisher, b.totalQty, b.availQty, b.useYn, d(b.reg)]));
    const idByName = new Map();
    for (const s of students) if (!idByName.has(s[2])) idByName.set(s[2], s[0]); // 이름이 겹치면 먼저 등록된 학생
    await insertMany(t, "tbl_loan (loan_id, student_id, book_id, loan_date, due_date, return_yn, return_date)",
        sample.loans.map((l, i) => [i + 1, idByName.get(l.student), l.bookId, d(l.loan), d(l.due), l.ret == null ? "N" : "Y", l.ret == null ? null : d(l.ret)]));

    // 다음 번호: 화면에서 새로 등록하면 이어서 받는다
    await t.rows("SELECT setval('seq_student', $1)", [students.length]);
    await t.rows("SELECT setval('seq_loan', $1)", [sample.loans.length]);
    for (const [key, value] of [["seeded_at", today], ["sample_version", SAMPLE_VERSION]]) {
        await t.rows(`INSERT INTO tbl_meta (meta_key, meta_value) VALUES ($1, $2)
                      ON CONFLICT (meta_key) DO UPDATE SET meta_value = EXCLUDED.meta_value`, [key, value]);
    }
}

async function insertMany(t, target, rows) {
    if (rows.length === 0) return;
    const width = rows[0].length, params = [];
    const values = rows.map((row, r) => "(" + row.map((value, c) => { params.push(value); return "$" + (r * width + c + 1); }).join(", ") + ")");
    await t.rows(`INSERT INTO ${target} VALUES ${values.join(", ")}`, params);
}
