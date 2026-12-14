// 화면 파일을 web/dist 로 모은다. Vercel 이 이 스크립트를 실행한다 (레포 루트의 vercel.json). /api 는 레포 루트의 api/ 함수가 맡는다.
// 화면 CSS·JS·이미지는 복사본을 따로 두지 않고 과제 버전(src/main/webapp)의 파일을 그대로 가져온다.
// 로컬 확인은 npm run dev (web/dev-server.mjs).
import { cpSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const web = dirname(fileURLToPath(import.meta.url));
const webapp = join(web, "..", "src", "main", "webapp");
const dist = join(web, "dist");

const files = [
    [join(web, "index.html"), "index.html"],
    [join(web, "intro.js"), "intro.js"],
    [join(web, "library", "index.html"), "library/index.html"],
    [join(web, "admin", "index.html"), "admin/index.html"],
    [join(web, "client.js"), "client.js"],
    [join(web, "web.css"), "web.css"],
    [join(webapp, "css", "style.css"), "css/style.css"],
    [join(webapp, "js", "app.js"), "js/app.js"],
    [join(webapp, "img", "favicon.svg"), "img/favicon.svg"],
    [join(webapp, "img", "logo.svg"), "img/logo.svg"],
    [join(web, "..", "docs", "erd.png"), "img/erd.png"],
    [join(web, "img", "app-icon.png"), "img/app-icon.png"],
    [join(web, "img", "app-icon.svg"), "img/app-icon.svg"],
    // 글꼴: Pretendard (SIL OFL 1.1, 라이선스 전문은 CSS 머리말). 브라우저는 화면에 쓰인 글자 조각(woff2)만 받는다.
    [join(web, "..", "node_modules", "pretendard", "dist", "web", "variable", "pretendardvariable-dynamic-subset.css"), "fonts/pretendard.css"],
    [join(web, "..", "node_modules", "pretendard", "dist", "web", "variable", "woff2-dynamic-subset"), "fonts/woff2-dynamic-subset"],
];

rmSync(dist, { recursive: true, force: true });
for (const [from, to] of files) {
    if (!existsSync(from)) throw new Error("파일이 없습니다: " + from);
    mkdirSync(dirname(join(dist, to)), { recursive: true });
    cpSync(from, join(dist, to), { recursive: true });
}
console.log("web/dist 생성 완료 (" + files.length + "개 파일)");
