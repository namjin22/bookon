/*
 * Book On 온라인 버전 화면 (공개 화면 / 관리자 화면 공용)
 * - 데이터와 규칙은 서버(/api, web/server)에 있다. 이 파일은 받아 온 데이터를 과제 버전 JSP와 같은 마크업·문구로 그린다.
 * - <body data-mode="admin"> 이면 관리자 화면: 로그인 후 도서·학생·대출을 등록·수정·삭제한다.
 *   아니면 공개 화면: 현황과 도서 목록만 읽기 전용으로 보여 준다 (개인정보 없음).
 * - 공통 동작(입력 검증, 확인 창, 반납 예정일 칩, 선택 목록 찾기)은 js/app.js(원본)의 함수를 다시 호출한다.
 */
(function () {
    "use strict";

    const ADMIN = document.body.dataset.mode === "admin";
    const app = () => document.getElementById("app");
    let flash = null; // 다음 화면에 한 번 보여 줄 안내 { type: "success"|"info"|"error", html }
    let session = null; // 관리자 화면: { admin, configured }
    let renderToken = 0; // 늦게 도착한 이전 화면 응답은 버린다
    let pendingHighlight = null;

    // ---------- 출력 ----------
    function esc(value) {
        return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
        });
    }
    const fmt = function (n) { return Number(n).toLocaleString("ko-KR"); };

    // ---------- 분야 (한국십진분류 주류: 도서 코드 첫 자리) ----------
    const KDC = ["총류", "철학", "종교", "사회과학", "자연과학", "기술과학", "예술", "언어", "문학", "역사"];
    const kdcOf = function (bookId) { return String(bookId).charAt(0); };
    // 도서 코드 + 분야 색 띠 + 분야 이름
    function bookCodeHtml(bookId) {
        const k = kdcOf(bookId);
        return '<span class="book-code"><span class="spine" data-kdc="' + esc(k) + '" aria-hidden="true"></span><span><span class="code">' + esc(bookId) + '</span><span class="cell-sub">' + esc(KDC[k] || "") + "</span></span></span>";
    }
    // 보유 권수만큼 작은 책등: 채워진 것이 대출 가능, 빈 것이 대출 중 (숫자는 옆에 그대로 쓴다)
    function copiesHtml(b) {
        if (b.totalQty > 6) return "";
        let html = '<span class="copies" aria-hidden="true">';
        for (let i = 0; i < b.totalQty; i++) html += i < b.availQty ? '<i class="in"></i>' : "<i></i>";
        return html + "</span>";
    }

    // ---------- 서버 ----------
    function ApiError(status, message, data) { this.status = status; this.message = message; this.data = data || {}; }
    async function api(method, path, body) {
        const options = { method: method, credentials: "same-origin", headers: { Accept: "application/json" } };
        if (method !== "GET") { options.headers["Content-Type"] = "application/json"; options.body = JSON.stringify(body || {}); }
        let res;
        try { res = await fetch("/api" + path, options); }
        catch (e) { throw new ApiError(0, "서버에 연결할 수 없습니다. 인터넷 연결을 확인하고 다시 시도하세요."); }
        let data = {};
        try { data = await res.json(); } catch (e) { /* 빈 응답 */ }
        if (!res.ok) throw new ApiError(res.status, data.error || "요청을 처리하지 못했습니다. (" + res.status + ")", data);
        return data;
    }
    function query(params, keys) {
        const q = new URLSearchParams();
        keys.forEach(function (k) { const v = params.get(k); if (v) q.set(k, v); });
        const s = q.toString();
        return s ? "?" + s : "";
    }

    // ---------- 페이지 번호 (WEB-INF/include/pager.jspf 와 같은 마크업) ----------
    function pagerHtml(routePath, pager, hidden) {
        if (pager.totalPages <= 1) return "";
        const button = function (n, label, extra) { return '<button type="submit" name="page" value="' + n + '"' + (extra || "") + ">" + label + "</button>"; };
        let html = '<form class="pager" data-route="' + routePath + '" aria-label="페이지 이동">';
        Object.keys(hidden).forEach(function (k) { if (hidden[k]) html += '<input type="hidden" name="' + k + '" value="' + esc(hidden[k]) + '">'; });
        html += button(pager.page - 1, "‹", (pager.page === 1 ? " disabled" : "") + ' aria-label="이전 페이지"');
        if (pager.startPage > 1) html += button(1, "1") + (pager.startPage > 2 ? '<span class="text-muted">…</span>' : "");
        for (let n = pager.startPage; n <= pager.endPage; n++) html += button(n, n, n === pager.page ? ' aria-current="page"' : "");
        if (pager.endPage < pager.totalPages) html += (pager.endPage < pager.totalPages - 1 ? '<span class="text-muted">…</span>' : "") + button(pager.totalPages, pager.totalPages);
        html += button(pager.page + 1, "›", (pager.page === pager.totalPages ? " disabled" : "") + ' aria-label="다음 페이지"');
        return html + "</form>";
    }

    // ---------- 라우팅 ----------
    function route() {
        const hash = location.hash.replace(/^#/, "") || "/main";
        const q = hash.indexOf("?");
        return { path: q < 0 ? hash : hash.slice(0, q), params: new URLSearchParams(q < 0 ? "" : hash.slice(q + 1)) };
    }
    function go(path, params, state) {
        const query = params ? new URLSearchParams(Object.entries(params).filter(function (e) { return e[1] !== "" && e[1] != null; })).toString() : "";
        const target = "#" + path + (query ? "?" + query : "");
        if (location.hash === target || (!location.hash && target === "#/main")) render(state); else { nextState = state || null; location.hash = target; }
    }
    let nextState = null;

    const PUBLIC_PAGES = {
        "/main": { view: publicMain, load: loadPublicMain, menu: "main", title: "" },
        "/books": { view: publicBooks, load: loadBooks, menu: "book", title: "도서" }
    };
    const ADMIN_PAGES = {
        "/main": { view: adminMain, load: loadAdminMain, menu: "main", title: "" },
        "/books": { view: bookList, load: loadBooks, menu: "book", title: "도서" },
        "/books/new": { view: bookForm, menu: "book", title: "도서 등록" },
        "/books/edit": { view: bookForm, load: loadBook, menu: "book", title: "도서 수정" },
        "/students": { view: studentList, load: loadStudents, menu: "student", title: "학생" },
        "/students/new": { view: studentForm, menu: "student", title: "학생 등록" },
        "/students/edit": { view: studentForm, load: loadStudent, menu: "student", title: "학생 수정" },
        "/loans": { view: loanList, load: loadLoans, menu: "loan", title: "대출" }
    };
    const LOGIN_PAGE = { view: loginPage, menu: "", title: "관리자 로그인" };

    async function render(state) {
        state = state || {};
        const token = ++renderToken, r = route();
        app().setAttribute("aria-busy", "true");
        let page = (ADMIN ? ADMIN_PAGES : PUBLIC_PAGES)[r.path] || (ADMIN ? ADMIN_PAGES : PUBLIC_PAGES)["/main"];
        try {
            if (ADMIN) {
                if (!session) session = await api("GET", "/session");
                updateAdminChrome();
                if (!session.admin) page = LOGIN_PAGE;
            }
            const data = page.load ? await page.load(r.params, state) : null;
            if (token !== renderToken) return;
            paint(page, page.view(r.params, state, data), state);
        } catch (e) {
            if (token !== renderToken) return;
            if (!(e instanceof ApiError)) { console.error(e); e = new ApiError(0, "화면을 그리지 못했습니다. 새로고침해 주세요."); }
            if (ADMIN && e.status === 401) {
                session = { admin: false, configured: true };
                updateAdminChrome();
                return paint(LOGIN_PAGE, loginPage(r.params, { error: "로그인 시간이 지났습니다. 다시 로그인하세요." }), {});
            }
            if (e.status === 404 && page.missing) { flash = { type: "error", html: esc(e.message) }; return go(page.missing); }
            paint(page, unavailablePage(e), state);
        }
    }

    function paint(page, html, state) {
        document.querySelectorAll(".nav-link[data-menu]").forEach(function (link) {
            const active = link.dataset.menu === page.menu;
            link.classList.toggle("active", active);
            if (active) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
        });
        document.title = (page.title ? page.title + " | " : "") + (ADMIN ? "Book On 관리자" : "Book On");
        app().innerHTML = html;
        app().removeAttribute("aria-busy");
        flash = null;
        // js/app.js(원본)의 동작을 새로 그린 화면에 다시 연결한다. 검증 리스너가 먼저 붙어야 아래 submit 처리에서 결과를 볼 수 있다.
        ["setupMessages", "setupDueDate", "setupConfirmButtons", "setupFormValidation", "setupPhoneFormat", "setupSelectFilters", "setupStudentHint"].forEach(function (name) {
            if (typeof window[name] === "function") window[name]();
        });
        bindForms();
        const focusTarget = state.focus ? document.getElementById(state.focus) : app().querySelector("[data-autofocus]");
        if (focusTarget) focusTarget.focus({ preventScroll: true });
        if (!state.keepScroll) window.scrollTo(0, 0);
    }

    function unavailablePage(e) {
        const noDb = e.data && e.data.code === "NO_DB";
        return heading(noDb ? "준비 중입니다" : "잠시 문제가 생겼습니다")
            + '<section class="panel"><div class="panel-content"><p class="message message-error">' + esc(e.message) + "</p>"
            + '<div class="form-actions"><button class="button button-secondary" type="button" data-retry>다시 시도</button></div></div></section>';
    }

    function flashHtml() {
        return flash ? '<p class="message message-' + flash.type + '" data-dismissible><span>' + flash.html + "</span></p>" : "";
    }
    function errorHtml(error) { return error ? '<p class="message message-error" role="alert">' + esc(error) + "</p>" : ""; }
    function field(errors, name) { return errors && errors[name] ? errors[name] : ""; }
    function invalid(errors, name) { return errors && errors[name] ? " invalid" : ""; }
    function ariaInvalid(errors, name) { return errors && errors[name] ? ' aria-invalid="true"' : ""; }
    function heading(title, action) {
        return '<div class="page-heading"><h1 class="page-title">' + title + "</h1>" + (action ? '<div class="page-actions">' + action + "</div>" : "") + "</div>";
    }
    // keep: 검색해도 유지할 다른 조건 (예: { status: "OVERDUE" }, { cls: "8" }). 초기화는 검색어만 지운다.
    function searchForm(routePath, label, placeholder, keyword, keep) {
        keep = keep || {};
        const kept = Object.keys(keep).filter(function (k) { return keep[k]; });
        const resetQuery = new URLSearchParams(kept.map(function (k) { return [k, keep[k]]; })).toString();
        return '<form class="search-form" data-route="' + routePath + '" role="search">'
            + kept.map(function (k) { return '<input type="hidden" name="' + k + '" value="' + esc(keep[k]) + '">'; }).join("")
            + '<label class="sr-only" for="keyword">' + label + '</label><input class="search-input" id="keyword" name="keyword" type="search" maxlength="100" placeholder="' + placeholder + '" value="' + esc(keyword) + '">'
            + '<button class="button button-secondary" type="submit">검색</button>'
            + (keyword ? '<a class="button button-ghost" href="#' + routePath + (resetQuery ? "?" + resetQuery : "") + '">초기화</a>' : "") + "</form>";
    }
    // 분야 고르기: 검색어는 유지하고 분야만 바꾼다
    function categoryChips(data) {
        const button = function (value, label) {
            const on = (data.cls || "") === value;
            return '<button class="cat-chip" type="submit" name="cls" value="' + value + '"' + (value ? ' data-kdc="' + value + '"' : "") + ' aria-pressed="' + on + '">' + label + "</button>";
        };
        return '<form class="cat-chips" data-route="/books" role="group" aria-label="분야">'
            + (data.keyword ? '<input type="hidden" name="keyword" value="' + esc(data.keyword) + '">' : "")
            + button("", "전체") + KDC.map(function (name, i) { return button(String(i), name); }).join("") + "</form>";
    }
    function summaryHtml(s, linked) {
        const item = function (href, label, value, extra, more) {
            const tag = href ? "a" : "div";
            return "<" + tag + ' class="summary-item' + (extra || "") + '"' + (href ? ' href="' + href + '"' : "") + '><div class="summary-label">' + label + '</div><div class="summary-value">' + fmt(value) + "<small>권</small></div>" + (more || "") + "</" + tag + ">";
        };
        const rate = s.totalQty > 0 ? Math.round(s.availQty / s.totalQty * 100) : 0;
        return '<div class="summary">' + item("#/books", "보유 도서", s.totalQty, "", '<div class="summary-note">' + "책장에 있는 모든 책</div>")
            + item("#/books", "대출 가능", s.availQty, " summary-avail", '<progress class="summary-meter" max="' + s.totalQty + '" value="' + s.availQty + '" aria-label="대출 가능 비율 ' + rate + '%"></progress><div class="summary-note">' + rate + "% 서가에 있음</div>")
            + item(linked ? "#/loans?status=UNRETURNED" : "", "대출 중", s.loaned, "", '<div class="summary-note">반납 기다리는 책</div>')
            + item(linked ? "#/loans?status=OVERDUE" : "", "연체", s.overdue, s.overdue > 0 ? " alert" : "", '<div class="summary-note">' + (s.overdue > 0 ? "반납 예정일이 지났어요" : "연체 없음") + "</div>") + "</div>";
    }
    function availHtml(b) {
        return copiesHtml(b) + (b.availQty > 0 ? b.availQty + " / " + b.totalQty : '<span class="full">0 / ' + b.totalQty + "</span>");
    }

    // ================= 공개 화면 =================
    async function loadPublicMain() {
        const all = await Promise.all([api("GET", "/summary"), api("GET", "/books/recent"), api("GET", "/categories")]);
        return { summary: all[0], books: all[1], categories: all[2] };
    }
    function publicMain(p, state, data) {
        const tiles = KDC.map(function (name, i) {
            const c = data.categories.find(function (x) { return x.cls === String(i); });
            const inner = '<span class="cat-no">' + i + '00</span><span class="cat-name">' + name + "</span>"
                + '<span class="cat-count">' + (c ? fmt(c.titles) + "종 · 대출 가능 " + fmt(c.avail) + "권" : "아직 없음") + "</span>";
            return c ? '<a class="cat" data-kdc="' + i + '" href="#/books?cls=' + i + '">' + inner + "</a>" : '<div class="cat cat-empty" data-kdc="' + i + '">' + inner + "</div>";
        }).join("");
        const covers = data.books.map(function (b) {
            const k = kdcOf(b.bookId);
            return '<li class="cover" data-kdc="' + esc(k) + '"><a class="cover-link" href="#/books?keyword=' + encodeURIComponent(b.bookId) + '">'
                + '<span class="cover-kind">' + esc(KDC[k] || "") + '</span><strong class="cover-title">' + esc(b.title) + '</strong><span class="cover-author">' + esc(b.author) + "</span>"
                + '<span class="cover-foot"><span class="num">' + availHtml(b) + '</span><span class="code">' + esc(b.bookId) + "</span></span></a></li>";
        }).join("");
        return '<section class="lib-hero"><p class="eyebrow">Book On 도서관</p><h1 class="lib-title">찾는 책이 있나요?</h1>'
            + '<p class="lib-lead">도서명, 저자, 도서 코드로 찾거나 분야별로 둘러보세요. 대출과 반납은 카운터에서 대출 번호로 합니다.</p>'
            + '<form class="lib-search" data-route="/books" role="search"><label class="sr-only" for="keyword">도서 검색</label><input class="search-input" id="keyword" name="keyword" type="search" maxlength="100" placeholder="예: 데미안, 한강, 813"><button class="button button-primary" type="submit">찾기</button></form></section>'
            + summaryHtml(data.summary, false)
            + '<section class="block"><div class="block-head"><h2 class="block-title">분야별로 둘러보기</h2><span class="panel-count">한국십진분류(KDC) 기준</span></div><div class="cat-grid">' + tiles + "</div></section>"
            + '<section class="block"><div class="block-head"><h2 class="block-title">새로 들어온 도서</h2><a class="button button-small button-ghost" href="#/books">전체 보기</a></div>'
            + (covers ? '<ol class="shelf">' + covers + "</ol>" : '<p class="empty-state">등록된 도서가 없습니다.</p>') + "</section>";
    }

    async function loadBooks(p) { return api("GET", "/books" + query(p, ["keyword", "cls", "page"])); }
    function bookRows(data, withActions) {
        const cols = withActions ? 6 : 5;
        return data.items.length ? data.items.map(function (b) {
            return "<tr><td>" + bookCodeHtml(b.bookId) + '</td><td><span class="cell-main">' + esc(b.title) + "</span></td>"
                + '<td class="col-optional">' + esc(b.author) + '</td><td class="col-optional">' + esc(b.publisher || "-") + "</td>"
                + '<td class="num">' + availHtml(b) + "</td>"
                + (withActions ? '<td><div class="cell-actions">'
                    + (b.availQty > 0 ? '<a class="button button-small button-primary" href="#/loans?book=' + encodeURIComponent(b.bookId) + '" aria-label="' + esc(b.title) + ' 대출">대출</a>' : "")
                    + '<a class="button button-small button-secondary" href="#/books/edit?id=' + encodeURIComponent(b.bookId) + '">수정</a>'
                    + '<form data-action="book-delete"><input type="hidden" name="bookId" value="' + esc(b.bookId) + '"><button class="button button-small button-danger" type="submit" data-confirm="‘' + esc(b.title) + '’ 도서를 삭제할까요?">삭제</button></form></div></td>' : "")
                + "</tr>";
        }).join("") : '<tr><td colspan="' + cols + '" class="empty-state">' + (data.keyword || data.cls ? "조건에 맞는 도서가 없습니다." : "등록된 도서가 없습니다.") + "</td></tr>";
    }
    function bookTable(data, withActions) {
        return '<section class="panel"><div class="panel-header"><h2 class="panel-title">도서 목록' + (data.cls ? " · " + esc(KDC[data.cls]) : "") + '</h2><span class="panel-count">' + fmt(data.pager.totalCount) + '종</span></div><div class="table-wrap"><table class="data-table">'
            + '<thead><tr><th>도서 코드</th><th>도서명</th><th class="col-optional">저자</th><th class="col-optional">출판사</th><th>대출 가능</th>' + (withActions ? "<th>관리</th>" : "") + "</tr></thead><tbody>"
            + bookRows(data, withActions) + "</tbody></table></div>" + pagerHtml("/books", data.pager, { keyword: data.keyword, cls: data.cls }) + "</section>";
    }
    function bookToolbar(data) {
        return '<div class="toolbar toolbar-books">' + searchForm("/books", "도서 검색", "도서명, 저자, 도서 코드", data.keyword, { cls: data.cls }) + categoryChips(data) + "</div>";
    }
    function publicBooks(p, state, data) {
        return heading("도서 찾기")
            + bookToolbar(data)
            + bookTable(data, false)
            + '<p class="field-note page-note">대출과 반납은 도서관 카운터에서 대출 번호로 합니다. 책등 그림은 보유 권수이고, 색이 찬 것이 지금 빌릴 수 있는 책입니다.</p>';
    }

    // ================= 관리자 화면 =================
    function updateAdminChrome() {
        const admin = !!(session && session.admin);
        document.querySelectorAll("[data-admin-only]").forEach(function (el) { el.hidden = !admin; });
    }

    function loginPage(p, state) {
        const configured = !session || session.configured !== false;
        return '<section class="panel login-panel"><div class="panel-content">'
            + '<p class="eyebrow">Book On 관리자</p><h1 class="login-title">관리자 로그인</h1><p class="login-lead">도서·학생·대출을 등록하고 고치려면 관리자 비밀번호로 로그인하세요.</p>'
            + errorHtml(state.error)
            + (configured ? "" : '<p class="message message-error">관리자 비밀번호가 아직 설정되지 않았습니다. Vercel 환경 변수 ADMIN_PASSWORD를 넣고 다시 배포하세요.</p>')
            + '<form data-action="login" data-disable-submit novalidate>'
            + '<div class="form-group"><label for="password">비밀번호</label><input class="form-input" id="password" name="password" type="password" autocomplete="current-password" data-validate="required" required aria-describedby="password-error"' + (configured ? "" : " disabled") + '><span class="form-error" id="password-error"></span></div>'
            + '<div class="form-actions"><a class="button button-secondary" href="/library/">도서관 화면</a><button class="button button-primary" type="submit"' + (configured ? "" : " disabled") + ">로그인</button></div>"
            + "</form></div></section>";
    }

    function loanBadge(l) {
        if (l.returnYn === "Y") return '<span class="badge badge-secondary">반납</span>';
        if (l.overdue) return '<span class="badge badge-danger">연체 ' + l.overdueDays + "일</span>";
        return '<span class="badge badge-warning">대출 중</span>';
    }
    function loanCells(l) {
        return '<td><span class="cell-main">' + esc(l.bookTitle) + '</span><span class="cell-sub code">' + esc(l.bookId) + "</span></td>"
            + '<td><span class="card-no">' + esc(l.cardNo) + "</span></td><td>" + esc(l.studentName) + "</td>"
            + '<td class="col-optional num">' + esc(l.loanDate) + "</td>";
    }

    // ---------- 홈 ----------
    async function loadAdminMain() {
        const both = await Promise.all([api("GET", "/summary"), api("GET", "/loans/recent")]);
        return { summary: both[0], recent: both[1] };
    }
    function adminMain(p, state, data) {
        return heading("대출 현황", '<a class="button button-secondary" href="#/students/new">학생 등록</a><a class="button button-secondary" href="#/books/new">도서 등록</a><a class="button button-primary" href="#/loans">대출 등록</a>')
            + flashHtml()
            + summaryHtml(data.summary, true)
            + '<section class="panel"><div class="panel-header"><h2 class="panel-title">최근 대출</h2><a class="button button-small button-ghost" href="#/loans">전체 보기</a></div><div class="table-wrap"><table class="data-table">'
            + '<thead><tr><th>도서</th><th>대출 번호</th><th>이름</th><th class="col-optional">대출일</th><th>반납 예정일</th><th>상태</th></tr></thead><tbody>'
            + (data.recent.length ? data.recent.map(function (l) {
                return "<tr" + (l.overdue ? ' class="row-overdue"' : "") + ">" + loanCells(l) + '<td class="num">' + esc(l.dueDate) + "</td><td>" + loanBadge(l) + "</td></tr>";
            }).join("") : '<tr><td colspan="6" class="empty-state">대출 기록이 없습니다.</td></tr>')
            + "</tbody></table></div></section>";
    }

    // ---------- 도서 ----------
    function bookList(p, state, data) {
        return heading("도서", '<a class="button button-primary" href="#/books/new">도서 등록</a>')
            + flashHtml() + errorHtml(state.error)
            + bookToolbar(data)
            + bookTable(data, true);
    }

    async function loadBook(p, state) {
        if (state.book) return state.book;
        return api("GET", "/books/" + encodeURIComponent(p.get("id") || ""));
    }
    ADMIN_PAGES["/books/edit"].missing = "/books";

    function bookForm(p, state, loaded) {
        const editing = route().path === "/books/edit";
        const book = state.book || loaded || {};
        const e = state.errors || {};
        const qty = state.totalQtyInput != null ? state.totalQtyInput : (book.totalQty > 0 ? book.totalQty : "");
        return heading(editing ? "도서 수정" : "도서 등록")
            + errorHtml(state.error)
            + '<section class="panel"><div class="panel-header"><h2 class="panel-title">도서 정보</h2></div><div class="panel-content">'
            + '<form data-action="book-save" data-disable-submit novalidate>'
            + (editing
                ? '<input type="hidden" name="bookId" value="' + esc(book.bookId) + '"><div class="form-group"><label for="bookCode">도서 코드</label><input class="form-input" id="bookCode" value="' + esc(book.bookId) + '" readonly aria-readonly="true"><span class="field-note">등록 후에는 바꿀 수 없습니다.</span></div>'
                : '<div class="form-group' + invalid(e, "kdc") + '"><label for="kdc">분류번호 <span>*</span></label><input class="form-input" id="kdc" name="kdc" maxlength="3" inputmode="numeric" placeholder="예: 813" data-validate="kdc" required aria-describedby="kdc-error"' + ariaInvalid(e, "kdc") + ' value="' + esc(state.kdc || "") + '">'
                    + '<span class="field-note">한국십진분류(KDC) 3자리. 같은 분류 안에서 일련번호가 붙습니다. (813 → 813-001)</span><span class="form-error" id="kdc-error">' + esc(field(e, "kdc")) + "</span></div>")
            + textField(e, "title", "도서명", 300, true, book.title)
            + textField(e, "author", "저자", 100, true, book.author)
            + textField(e, "publisher", "출판사", 100, false, book.publisher)
            + '<div class="form-group' + invalid(e, "totalQty") + '"><label for="totalQty">보유 권수 <span>*</span></label><input class="form-input" id="totalQty" name="totalQty" type="number" min="1" max="999" placeholder="1~999" data-validate="quantity" required aria-describedby="totalQty-error"' + ariaInvalid(e, "totalQty") + ' value="' + esc(qty) + '"><span class="form-error" id="totalQty-error">' + esc(field(e, "totalQty")) + "</span></div>"
            + '<div class="form-actions"><a class="button button-secondary" href="#/books">취소</a><button class="button button-primary" type="submit">' + (editing ? "저장" : "등록") + "</button></div>"
            + "</form></div></section>";
    }
    function textField(e, name, label, max, required, value) {
        return '<div class="form-group' + invalid(e, name) + '"><label for="' + name + '">' + label + (required ? " <span>*</span>" : "") + "</label>"
            + '<input class="form-input" id="' + name + '" name="' + name + '" maxlength="' + max + '"' + (required ? ' data-validate="required" required' : "")
            + ' aria-describedby="' + name + '-error"' + ariaInvalid(e, name) + ' value="' + esc(value || "") + '"><span class="form-error" id="' + name + '-error">' + esc(field(e, name)) + "</span></div>";
    }

    async function saveBook(data) {
        const editing = data.has("bookId");
        const body = { kdc: data.get("kdc"), title: data.get("title"), author: data.get("author"), publisher: data.get("publisher"), totalQty: data.get("totalQty") };
        const back = { book: { bookId: data.get("bookId"), title: body.title, author: body.author, publisher: body.publisher }, kdc: body.kdc, totalQtyInput: body.totalQty, keepScroll: true };
        try {
            const result = editing ? await api("PUT", "/books/" + encodeURIComponent(data.get("bookId")), body) : await api("POST", "/books", body);
            flash = { type: "success", html: esc(result.message) };
            go("/books");
        } catch (e) {
            if (e.status === 401) return render();
            render(Object.assign(back, e.data && e.data.errors ? { errors: e.data.errors } : { error: e.message }));
        }
    }
    async function deleteBook(data) {
        try {
            const result = await api("DELETE", "/books/" + encodeURIComponent(data.get("bookId")));
            flash = { type: "success", html: esc(result.message) };
            render({ keepScroll: true });
        } catch (e) { render(e.status === 401 ? {} : { error: e.message, keepScroll: true }); }
    }

    // ---------- 학생 ----------
    async function loadStudents(p) { return api("GET", "/students" + query(p, ["keyword", "page"])); }
    function studentList(p, state, data) {
        const highlight = state.highlight, max = 3;
        return heading("학생", '<a class="button button-primary" href="#/students/new">학생 등록</a>')
            + flashHtml() + errorHtml(state.error)
            + '<div class="toolbar">' + searchForm("/students", "학생 검색", "대출 번호 또는 이름", data.keyword) + "</div>"
            + '<section class="panel"><div class="panel-header"><h2 class="panel-title">학생 목록</h2><span class="panel-count">' + fmt(data.pager.totalCount) + '명</span></div><div class="table-wrap"><table class="data-table">'
            + '<thead><tr><th>대출 번호</th><th>이름</th><th class="col-optional">연락처</th><th>상태</th><th>대출</th><th>관리</th></tr></thead><tbody>'
            + (data.items.length ? data.items.map(function (s) {
                let status;
                if (s.penalized) status = '<span class="badge badge-danger">대출 정지</span><span class="loan-count">' + esc(s.penaltyEndDate) + "부터 가능</span>";
                else if (s.overdueCount > 0) status = '<span class="badge badge-warning">연체 ' + s.overdueCount + "권</span>";
                else status = '<span class="badge badge-success">이용 가능</span>';
                return "<tr" + (highlight === s.cardNo ? ' class="row-highlight"' : "") + '><td><span class="card-no">' + esc(s.cardNo) + "</span></td>"
                    + '<td><span class="cell-main">' + esc(s.studentName) + '</span></td><td class="col-optional num">' + esc(s.phone || "-") + "</td>"
                    + "<td>" + status + "</td>"
                    + '<td class="num"><span class="' + (s.loanCount >= max ? "full" : "") + '">' + s.loanCount + " / " + max + "</span></td>"
                    + '<td><div class="cell-actions"><a class="button button-small button-primary" href="#/loans?student=' + s.studentId + '" aria-label="' + esc(s.studentName) + ' 대출">대출</a>'
                    + '<a class="button button-small button-secondary" href="#/students/edit?id=' + s.studentId + '">수정</a>'
                    + '<form data-action="student-delete"><input type="hidden" name="studentId" value="' + s.studentId + '"><button class="button button-small button-danger" type="submit" data-confirm="' + esc(s.cardNo + " " + s.studentName) + ' 학생을 삭제할까요?">삭제</button></form></div></td></tr>';
            }).join("") : '<tr><td colspan="6" class="empty-state">' + (data.keyword ? "검색 결과가 없습니다." : "등록된 학생이 없습니다.") + "</td></tr>")
            + "</tbody></table></div>" + pagerHtml("/students", data.pager, { keyword: data.keyword }) + "</section>";
    }

    async function loadStudent(p, state) {
        if (state.student) return state.student;
        return api("GET", "/students/" + encodeURIComponent(p.get("id") || "0"));
    }
    ADMIN_PAGES["/students/edit"].missing = "/students";

    function studentForm(p, state, loaded) {
        const editing = route().path === "/students/edit";
        const student = state.student || loaded || {};
        const e = state.errors || {};
        return heading(editing ? "학생 수정" : "학생 등록")
            + errorHtml(state.error)
            + '<section class="panel"><div class="panel-content">'
            + '<form data-action="student-save" data-disable-submit novalidate>'
            + (editing ? '<input type="hidden" name="studentId" value="' + esc(student.studentId) + '">' : "")
            + '<div class="form-group"><label id="cardNo-label">대출 번호</label><div class="readonly-box" aria-labelledby="cardNo-label">'
            + (editing ? '<span class="card-no">' + esc(student.cardNo) + "</span>" : '<span class="text-muted">등록하면 자동으로 부여됩니다.</span>')
            + '</div><span class="field-note">등록연도-순번 형식이며 바꿀 수 없습니다.</span></div>'
            + '<div class="form-group' + invalid(e, "studentName") + '"><label for="studentName">이름 <span>*</span></label><input class="form-input" id="studentName" name="studentName" maxlength="30" autocomplete="off" data-validate="required" required aria-describedby="studentName-error"' + ariaInvalid(e, "studentName") + ' value="' + esc(student.studentName) + '"><span class="form-error" id="studentName-error">' + esc(field(e, "studentName")) + "</span></div>"
            + '<div class="form-group' + invalid(e, "phone") + '"><label for="phone">연락처</label><input class="form-input" id="phone" name="phone" type="tel" maxlength="13" inputmode="numeric" placeholder="010-0000-0000" autocomplete="off" data-validate="phone" aria-describedby="phone-error"' + ariaInvalid(e, "phone") + ' value="' + esc(student.phone) + '"><span class="form-error" id="phone-error">' + esc(field(e, "phone")) + "</span></div>"
            + '<div class="form-actions"><a class="button button-secondary" href="#/students">취소</a><button class="button button-primary" type="submit">' + (editing ? "저장" : "등록") + "</button></div>"
            + "</form></div></section>";
    }

    async function saveStudent(data) {
        const editing = data.has("studentId");
        const body = { studentName: data.get("studentName"), phone: data.get("phone") };
        const back = { student: { studentId: data.get("studentId"), cardNo: (document.querySelector(".readonly-box .card-no") || {}).textContent, studentName: body.studentName, phone: body.phone }, keepScroll: true };
        try {
            if (editing) {
                const result = await api("PUT", "/students/" + encodeURIComponent(data.get("studentId")), body);
                flash = { type: "success", html: esc(result.message) };
                return go("/students");
            }
            const result = await api("POST", "/students", body);
            flash = { type: "success", html: esc(result.message) + ' 대출 번호 <strong class="card-no">' + esc(result.cardNo) + "</strong>" };
            if (location.hash === "#/students") render({ highlight: result.cardNo }); else { pendingHighlight = result.cardNo; location.hash = "#/students"; }
        } catch (e) {
            if (e.status === 401) return render();
            if (e.status === 404) { flash = { type: "error", html: esc(e.message) }; return go("/students"); }
            render(Object.assign(back, e.data && e.data.errors ? { errors: e.data.errors } : { error: e.message }));
        }
    }
    async function deleteStudent(data) {
        try {
            const result = await api("DELETE", "/students/" + encodeURIComponent(data.get("studentId")));
            flash = { type: "success", html: esc(result.message) };
            render({ keepScroll: true });
        } catch (e) { render(e.status === 401 ? {} : { error: e.message, keepScroll: true }); }
    }

    // ---------- 대출 ----------
    async function loadLoans(p) {
        const both = await Promise.all([api("GET", "/loans" + query(p, ["keyword", "status", "page"])), api("GET", "/loans/options")]);
        return { list: both[0], options: both[1] };
    }
    function loanList(p, state, data) {
        const list = data.list, max = data.options.maxLoanCount, keyword = list.keyword, status = list.status;
        // 도서·학생 목록의 [대출] 버튼으로 오면 그 도서/학생을 미리 고르고, 나머지 칸으로 바로 간다
        const form = state.form || { studentId: p.get("student") || "", bookId: p.get("book") || "" };
        const focusOn = state.form ? "" : form.bookId && !form.studentId ? "studentFilter" : form.studentId && !form.bookId ? "bookFilter" : "";
        const studentOptions = data.options.students.map(function (s) {
            let st, label, note;
            if (s.penalized) { st = "penalized"; label = "대출 정지"; note = "대출 정지 중 · " + s.penaltyEndDate + "부터 가능"; }
            else if (s.overdueCount > 0) { st = "overdue"; label = "연체"; note = "연체 도서 " + s.overdueCount + "권 · 반납 후 대출 가능"; }
            else if (s.loanCount >= max) { st = "limit"; label = s.loanCount + "/" + max; note = "대출 한도(" + max + "권) 도달"; }
            else { st = "ok"; label = s.loanCount + "/" + max; note = "대출 가능 · " + s.loanCount + "/" + max + "권"; }
            return '<option value="' + s.studentId + '" data-state="' + st + '" data-note="' + esc(note) + '" data-search="' + esc((s.cardNo + " " + s.studentName).toLowerCase()) + '"'
                + (String(form.studentId) === String(s.studentId) ? " selected" : "") + ">" + esc(s.cardNo + " " + s.studentName + " (" + label + ")") + "</option>";
        }).join("");
        const bookOptions = data.options.books.map(function (b) {
            return '<option value="' + esc(b.bookId) + '" data-search="' + esc(b.bookId + " " + b.title.toLowerCase()) + '"' + (form.bookId === b.bookId ? " selected" : "") + ">" + esc(b.bookId + " " + b.title) + " (" + b.availQty + "권)</option>";
        }).join("");
        const tabs = [["ALL", "전체"], ["UNRETURNED", "대출 중"], ["OVERDUE", "연체"], ["RETURNED", "반납"]].map(function (t) {
            return '<button class="tab' + (status === t[0] ? " active" : "") + '" type="submit" name="status" value="' + t[0] + '" aria-pressed="' + (status === t[0]) + '">' + t[1] + "</button>";
        }).join("");
        return heading("대출")
            + flashHtml() + errorHtml(state.error)
            + '<section class="panel" id="borrow"><div class="panel-header"><h2 class="panel-title">대출 등록</h2><span class="panel-count">1인 최대 ' + max + '권</span></div><div class="panel-content">'
            + '<form data-action="borrow" data-disable-submit novalidate><div class="form-grid">'
            + '<div class="form-group"><label for="studentId">학생 <span>*</span></label><div class="field-stack">'
            + '<label class="sr-only" for="studentFilter">학생 찾기</label><input class="form-input" id="studentFilter" type="search" placeholder="대출 번호 또는 이름" autocomplete="off" data-filter-for="studentId" aria-describedby="studentFilter-count"' + (focusOn === "studentFilter" ? " data-autofocus" : "") + '>'
            + '<select class="form-select" id="studentId" name="studentId" data-validate="required" required aria-describedby="studentId-hint studentId-error"><option value="">선택</option>' + studentOptions + "</select>"
            + '<span class="field-note" id="studentFilter-count" aria-live="polite"></span></div>'
            + '<span class="field-hint" id="studentId-hint" aria-live="polite"></span><span class="form-error" id="studentId-error"></span></div>'
            + '<div class="form-group"><label for="bookId">도서 <span>*</span></label><div class="field-stack">'
            + '<label class="sr-only" for="bookFilter">도서 찾기</label><input class="form-input" id="bookFilter" type="search" placeholder="도서명 또는 도서 코드" autocomplete="off" data-filter-for="bookId" aria-describedby="bookFilter-count"' + (focusOn === "bookFilter" ? " data-autofocus" : "") + '>'
            + '<select class="form-select" id="bookId" name="bookId" data-validate="required" required aria-describedby="bookId-error"><option value="">선택</option>' + bookOptions + "</select>"
            + '<span class="field-note" id="bookFilter-count" aria-live="polite"></span></div><span class="form-error" id="bookId-error"></span></div>'
            + '<div class="form-group"><label for="dueDate">반납 예정일 <span>*</span></label><input class="form-input" type="date" id="dueDate" name="dueDate" data-validate="required" required aria-describedby="dueDate-error" value="' + esc(form.dueDate || "") + '">'
            + '<div class="chips" role="group" aria-label="반납 예정일"><button class="chip" type="button" data-due-days="7">1주</button><button class="chip" type="button" data-due-days="14">2주</button><button class="chip" type="button" data-due-days="21">3주</button></div>'
            + '<span class="form-error" id="dueDate-error"></span></div>'
            + '</div><div class="form-actions"><button class="button button-primary" type="submit">대출 등록</button></div></form></div></section>'
            + '<div class="toolbar"><form class="tabs" data-route="/loans" role="group" aria-label="대출 상태">' + (keyword ? '<input type="hidden" name="keyword" value="' + esc(keyword) + '">' : "") + tabs + "</form>"
            + searchForm("/loans", "대출 검색", "도서명, 이름, 대출 번호", keyword, { status: status }) + "</div>"
            + '<section class="panel"><div class="panel-header"><h2 class="panel-title">대출 기록</h2><span class="panel-count">' + fmt(list.pager.totalCount) + '건</span></div><div class="table-wrap"><table class="data-table">'
            + '<thead><tr><th>도서</th><th>대출 번호</th><th>이름</th><th class="col-optional">대출일</th><th>반납 예정일</th><th>상태</th><th></th></tr></thead><tbody>'
            + (list.items.length ? list.items.map(function (l) {
                return "<tr" + (l.overdue ? ' class="row-overdue"' : "") + ">" + loanCells(l)
                    + '<td class="num">' + esc(l.dueDate) + (l.returnYn === "Y" ? '<span class="cell-sub">반납 ' + esc(l.returnDate) + "</span>" : "") + "</td>"
                    + "<td>" + loanBadge(l) + "</td><td>"
                    + (l.returnYn === "Y" ? "" : '<form data-action="return"><input type="hidden" name="loanId" value="' + l.loanId + '"><button class="button button-small button-secondary" type="submit" data-confirm="‘' + esc(l.bookTitle) + "’ (" + esc(l.cardNo + " " + l.studentName) + ') 반납할까요?">반납</button></form>')
                    + "</td></tr>";
            }).join("") : '<tr><td colspan="7" class="empty-state">' + (keyword || status !== "ALL" ? "조건에 맞는 대출 기록이 없습니다." : "대출 기록이 없습니다.") + "</td></tr>")
            + "</tbody></table></div>" + pagerHtml("/loans", list.pager, { keyword: keyword, status: status }) + "</section>";
    }

    async function borrow(data) {
        const body = { studentId: data.get("studentId"), bookId: data.get("bookId"), dueDate: data.get("dueDate") };
        try {
            const result = await api("POST", "/loans", body);
            flash = { type: "success", html: esc(result.message) };
            go("/loans");
        } catch (e) { render(e.status === 401 ? {} : { error: e.message, form: body }); }
    }
    async function returnLoan(data) {
        try {
            const result = await api("POST", "/loans/" + encodeURIComponent(data.get("loanId")) + "/return");
            flash = { type: result.type || "success", html: esc(result.message) };
            render({ keepScroll: true });
        } catch (e) { render(e.status === 401 ? {} : { error: e.message, keepScroll: true }); }
    }

    // ---------- 로그인·로그아웃·초기화 ----------
    async function login(data) {
        try {
            session = Object.assign({}, session, await api("POST", "/login", { password: data.get("password") || "" }));
            updateAdminChrome();
            render();
        } catch (e) {
            paint(LOGIN_PAGE, loginPage(null, { error: e.message }), { focus: "password" });
        }
    }
    async function logout() {
        try { await api("POST", "/logout"); } catch (e) { /* 쿠키가 이미 없어도 화면은 로그인으로 */ }
        session = { admin: false, configured: session ? session.configured : true };
        updateAdminChrome();
        go("/main");
    }
    async function resetData() {
        if (!confirm("지금까지 입력한 내용을 모두 지우고 샘플 데이터로 되돌릴까요? 되돌릴 수 없습니다.")) return;
        try {
            const result = await api("POST", "/reset");
            flash = { type: "info", html: esc(result.message) };
            go("/main");
        } catch (e) { render(e.status === 401 ? {} : { error: e.message }); }
    }

    // ---------- 폼 연결 ----------
    function bindForms() {
        app().querySelectorAll("form").forEach(function (form) {
            form.addEventListener("submit", function (event) {
                if (event.defaultPrevented) return; // app.js 검증이 막은 경우
                event.preventDefault();
                let data;
                try { data = new FormData(form, event.submitter); } catch (e) { data = new FormData(form); if (event.submitter && event.submitter.name) data.set(event.submitter.name, event.submitter.value); }
                if (form.dataset.route) {
                    const params = {}; data.forEach(function (v, k) { params[k] = String(v).trim(); });
                    return go(form.dataset.route, params);
                }
                const handler = ({ "book-save": saveBook, "book-delete": deleteBook, "student-save": saveStudent, "student-delete": deleteStudent, borrow: borrow, "return": returnLoan, login: login })[form.dataset.action];
                if (handler) handler(data);
            });
        });
        app().querySelectorAll("[data-retry]").forEach(function (button) { button.addEventListener("click", function () { render(); }); });
    }

    window.addEventListener("hashchange", function () {
        if (pendingHighlight) { const h = pendingHighlight; pendingHighlight = null; return render({ highlight: h }); }
        const state = nextState; nextState = null;
        render(state || {});
    });
    document.addEventListener("DOMContentLoaded", function () {
        const logoutButton = document.getElementById("logout"), resetButton = document.getElementById("reset-data");
        if (logoutButton) logoutButton.addEventListener("click", logout);
        if (resetButton) resetButton.addEventListener("click", resetData);
        render();
    });
})();
