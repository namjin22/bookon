// 테스트·로컬 실행용: PGlite(WASM Postgres)를 web/server/db.js 와 같은 모양으로 감싼다.
import { PGlite } from "@electric-sql/pglite";

export async function pgliteDatabase(dataDir) {
    const pg = await PGlite.create(dataDir);
    let queue = Promise.resolve(); // PGlite 는 연결이 하나라 트랜잭션을 차례로 돌린다
    const serial = (job) => { const next = queue.then(job, job); queue = next.catch(() => {}); return next; };
    const wrap = (target) => ({
        rows: async (sql, params) => (await target.query(sql, params)).rows,
        exec: (sql) => target.exec(sql),
    });
    return {
        query: (sql, params) => serial(async () => (await pg.query(sql, params)).rows),
        tx: (fn) => serial(() => pg.transaction((tx) => fn(wrap(tx)))),
        close: () => pg.close(),
    };
}
