// 화면과 상관없는 공통 규칙. 값은 과제 버전(src/main/java)과 같다.
export const MAX_LOAN_COUNT = 3; // LoanDAO.MAX_LOAN_COUNT
export const PAGE_SIZE = 15; // util.Pager.PAGE_SIZE
export const PAGE_WINDOW = 2; // util.Pager.WINDOW
export const KEYWORD_MAX = 100;

// 서버가 어느 지역에서 돌든 날짜는 한국 기준으로 센다.
const seoulDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });
export function seoulToday(now = new Date()) {
    return seoulDate.format(now); // yyyy-MM-dd
}

function utc(value) {
    const [y, m, d] = value.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
}
export function addDays(value, days) {
    return new Date(utc(value) + days * 86400000).toISOString().slice(0, 10);
}
export function isDate(value) {
    if (typeof value !== "string" || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) return false;
    return new Date(utc(value)).toISOString().slice(0, 10) === value; // 2026-02-30 같은 날짜를 걸러낸다
}

// util.Pager.of 와 같은 규칙: 숫자가 아니면 1페이지, 범위를 넘으면 마지막 페이지
export function pageOf(totalCount, pageParam) {
    const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
    const requested = /^[1-9][0-9]{0,4}$/.test(String(pageParam ?? "")) ? Number(pageParam) : 1;
    const page = Math.min(Math.max(1, requested), totalPages);
    return {
        page, totalPages, totalCount,
        startPage: Math.max(1, page - PAGE_WINDOW),
        endPage: Math.min(totalPages, page + PAGE_WINDOW),
        offset: (page - 1) * PAGE_SIZE,
    };
}

// util.Korean.josa: 받침이 있으면 withFinal, 없으면 withoutFinal
export function josa(word, withFinal, withoutFinal) {
    const code = word.charCodeAt(word.length - 1);
    return word + (code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 !== 0 ? withFinal : withoutFinal);
}

// DB 길이(문자 수)와 같게 코드 포인트로 센다.
export function length(text) {
    return Array.from(text).length;
}

export function text(value) {
    return typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "";
}

export function keyword(value) {
    return Array.from(text(value)).slice(0, KEYWORD_MAX).join("");
}

export function checkText(errors, name, input, label, max, required) {
    if (required && input === "") errors[name] = josa(label, "을", "를") + " 입력하세요.";
    else if (length(input) > max) errors[name] = josa(label, "은", "는") + " " + max + "자 이하로 입력하세요.";
    else if (/[\u0000-\u001f\u007f]/.test(input)) errors[name] = label + "에 쓸 수 없는 문자가 있습니다.";
}

export class AppError extends Error {
    constructor(status, message, extra = {}) {
        super(message);
        this.status = status;
        this.extra = extra;
    }
}
export const fail = (status, message, extra) => new AppError(status, message, extra);
