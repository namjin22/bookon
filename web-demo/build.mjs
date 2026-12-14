// 체험 데모를 web-demo/dist 로 만든다. Vercel 이 이 스크립트를 실행한다 (레포 루트의 vercel.json).
// 화면 CSS·JS·이미지는 복사본을 따로 두지 않고 실제 앱(src/main/webapp)의 파일을 그대로 가져온다.
// 로컬 확인: node web-demo/build.mjs 후 web-demo/dist/index.html 을 브라우저로 연다.
import { cpSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const demo = dirname(fileURLToPath(import.meta.url));
const webapp = join(demo, "..", "src", "main", "webapp");
const dist = join(demo, "dist");

const files = [
    [join(demo, "index.html"), "index.html"],
    [join(demo, "demo.js"), "demo.js"],
    [join(demo, "sample-data.js"), "sample-data.js"],
    [join(webapp, "css", "style.css"), "css/style.css"],
    [join(webapp, "js", "app.js"), "js/app.js"],
    [join(webapp, "img", "favicon.svg"), "img/favicon.svg"],
    [join(webapp, "img", "logo.svg"), "img/logo.svg"],
];

rmSync(dist, { recursive: true, force: true });
for (const [from, to] of files) {
    if (!existsSync(from)) throw new Error("파일이 없습니다: " + from);
    mkdirSync(dirname(join(dist, to)), { recursive: true });
    cpSync(from, join(dist, to));
}
console.log("web-demo/dist 생성 완료 (" + files.length + "개 파일)");
