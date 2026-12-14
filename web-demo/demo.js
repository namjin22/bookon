/*
 * BookOn 체험 데모 (Vercel 정적 배포용)
 * 실제 서비스(JSP·Servlet·Oracle)의 화면과 규칙(docs/contract.md)을 브라우저 안에서 흉내 낸다.
 * - 데이터: localStorage. 처음 열면 sql/02_sample_data.sql 과 같은 샘플을 오늘 날짜 기준으로 만든다.
 * - 화면: JSP와 같은 마크업·클래스를 쓰고, 공통 동작은 js/app.js(원본)의 함수를 그대로 다시 호출한다.
 * - 규칙: 대출 번호(등록연도-순번), 최대 3권, 대출 정지·연체·재고 확인 순서, 연체 반납 시 정지 누적.
 */
(function () {
    "use strict";

    const STORAGE_KEY = "bookon-demo-v3";
    const MAX_LOAN_COUNT = 3;
    const app = () => document.getElementById("app");
    let flash = null; // 다음 화면에 한 번 보여 줄 안내 { type: "success"|"info", html }

    // ---------- 날짜 (모두 로컬 yyyy-MM-dd 문자열) ----------
    function pad(n, width) { return String(n).padStart(width, "0"); }
    function format(date) { return date.getFullYear() + "-" + pad(date.getMonth() + 1, 2) + "-" + pad(date.getDate(), 2); }
    function parse(value) { const p = value.split("-").map(Number); return new Date(p[0], p[1] - 1, p[2]); }
    function today() { return format(new Date()); }
    function addDays(value, days) { const d = parse(value); d.setDate(d.getDate() + days); return format(d); }
    function diffDays(a, b) { return Math.round((Date.UTC(...ymd(a)) - Date.UTC(...ymd(b))) / 86400000); }
    function ymd(value) { const p = value.split("-").map(Number); return [p[0], p[1] - 1, p[2]]; }
    function maxDate(a, b) { return a > b ? a : b; }

    // ---------- 출력 ----------
    function esc(value) {
        return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
        });
    }
    function length(text) { return Array.from(text).length; } // DB(CHAR 기준)처럼 코드 포인트로 센다

    // ---------- 데이터 ----------
    function seed() {
        const t = today(), d = function (n) { return addDays(t, n); };
        const db = { seqStudent: 0, seqLoan: 0, students: [], books: [], loans: [] };
        [["정도윤", "010-4821-1012", "Y", -70, null], ["강하은", "010-3390-2227", "Y", -70, null],
         ["김민준", "010-5521-2101", "Y", -60, null], ["이서연", "010-7743-2102", "Y", -60, -8],
         ["박지호", null, "Y", -55, 2], ["최수아", "010-2967-2308", "Y", -50, null],
         ["윤서준", "010-6154-3105", "Y", -45, null], ["임지우", "010-8812-3320", "N", -45, null]
        ].forEach(function (s) {
            const id = ++db.seqStudent, regDate = d(s[3]);
            db.students.push({ studentId: id, cardNo: cardNo(regDate.slice(0, 4), id), studentName: s[0], phone: s[1],
                useYn: s[2], regDate: regDate, penaltyEndDate: s[4] == null ? null : d(s[4]) });
        });
        [["813-001", "소년이 온다", "한강", "창비", 3, 2, "Y"], ["813-002", "채식주의자", "한강", "창비", 2, 2, "Y"],
         ["813-003", "82년생 김지영", "조남주", "민음사", 2, 2, "Y"], ["813-004", "불편한 편의점", "김호연", "나무옆의자", 3, 2, "Y"],
         ["813-005", "아몬드", "손원평", "창비", 2, 2, "Y"], ["813-006", "달러구트 꿈 백화점", "이미예", "팩토리나인", 2, 1, "Y"],
         ["843-001", "파친코", "이민진", "인플루엔셜", 2, 1, "Y"], ["440-001", "코스모스", "칼 세이건", "사이언스북스", 1, 1, "Y"],
         ["909-001", "총, 균, 쇠", "재레드 다이아몬드", "문학사상", 1, 1, "Y"], ["909-002", "사피엔스", "유발 하라리", "김영사", 3, 2, "Y"],
         ["863-001", "어린 왕자", "앙투안 드 생텍쥐페리", "열린책들", 2, 2, "Y"], ["853-001", "데미안", "헤르만 헤세", "민음사", 1, 1, "N"],
         ["843-002", "해리 포터와 마법사의 돌", "J.K. 롤링", "문학수첩", 3, 3, "Y"], ["833-001", "나미야 잡화점의 기적", "히가시노 게이고", "현대문학", 2, 2, "Y"],
         ["470-001", "이기적 유전자", "리처드 도킨스", "을유문화사", 1, 1, "Y"], ["005-001", "클린 코드", "로버트 C. 마틴", "인사이트", 1, 0, "Y"],
         ["005-002", "혼자 공부하는 자바", "신용권", "한빛미디어", 2, 1, "Y"], ["005-003", "SQL 첫걸음", "아사이 아츠시", "한빛미디어", 2, 2, "Y"]
        ].forEach(function (b, i) {
            db.books.push({ bookId: b[0], title: b[1], author: b[2], publisher: b[3], totalQty: b[4], availQty: b[5], useYn: b[6], regDate: d(-90), order: i });
        });
        const byName = function (name) { return db.students.find(function (s) { return s.studentName === name; }).studentId; };
        [["김민준", "813-001", -20, -6, -9], ["이서연", "813-005", -18, -4, -5], ["박지호", "909-002", -14, -6, -2],
         ["이서연", "843-002", -30, -20, -14], ["최수아", "813-004", -12, 2, null], ["윤서준", "813-006", -3, 11, null],
         ["김민준", "813-001", -4, 10, null], ["최수아", "843-001", -2, 12, null], ["정도윤", "005-001", -25, -11, null],
         ["강하은", "005-002", -22, -8, null], ["최수아", "909-002", -5, 9, null]
        ].forEach(function (l) {
            db.loans.push({ loanId: ++db.seqLoan, studentId: byName(l[0]), bookId: l[1], loanDate: d(l[2]), dueDate: d(l[3]),
                returnYn: l[4] == null ? "N" : "Y", returnDate: l[4] == null ? null : d(l[4]) });
        });
        return db;
    }
    function load() {
        try {
            const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
            if (saved && Array.isArray(saved.students)) return saved;
        } catch (e) { /* 깨진 값이면 새로 만든다 */ }
        const db = seed(); save(db); return db;
    }
    function save(db) { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); } catch (e) { /* 저장 불가(사생활 보호 모드 등)면 메모리에서만 */ } }
    let db = load();

    // 대출 번호 = 등록연도-순번 (StudentDAO.formatCardNo 와 같은 규칙)
    function cardNo(year, studentId) { return year + "-" + pad(studentId, 4); }

    function studentStatus(s) {
        const t = today();
        const open = db.loans.filter(function (l) { return l.studentId === s.studentId && l.returnYn === "N"; });
        return Object.assign({}, s, {
            penalized: !!s.penaltyEndDate && s.penaltyEndDate > t,
            loanCount: open.length,
            overdueCount: open.filter(function (l) { return l.dueDate < t; }).length
        });
    }
    function loanView(l) {
        const t = today(), s = db.students.find(function (x) { return x.studentId === l.studentId; }), b = db.books.find(function (x) { return x.bookId === l.bookId; });
        const overdue = l.returnYn === "N" && l.dueDate < t;
        return Object.assign({}, l, { studentName: s.studentName, cardNo: s.cardNo, bookTitle: b.title, overdue: overdue, overdueDays: overdue ? diffDays(t, l.dueDate) : 0 });
    }
    function loansSorted() {
        return db.loans.slice().sort(function (a, b) { return a.loanDate === b.loanDate ? b.loanId - a.loanId : (a.loanDate < b.loanDate ? 1 : -1); }).map(loanView);
    }
    function activeBooks() {
        return db.books.filter(function (b) { return b.useYn === "Y"; })
            .sort(function (a, b) { return a.regDate === b.regDate ? (a.bookId < b.bookId ? 1 : -1) : (a.regDate < b.regDate ? 1 : -1); });
    }
    function activeStudents() {
        return db.students.filter(function (s) { return s.useYn === "Y"; }).map(studentStatus);
    }

    // ---------- 라우팅 ----------
    function route() {
        const hash = location.hash.replace(/^#/, "") || "/main";
        const q = hash.indexOf("?");
        return { path: q < 0 ? hash : hash.slice(0, q), params: new URLSearchParams(q < 0 ? "" : hash.slice(q + 1)) };
    }
    function go(path, params) {
        const query = params ? new URLSearchParams(Object.entries(params).filter(function (e) { return e[1] !== "" && e[1] != null; })).toString() : "";
        const target = "#" + path + (query ? "?" + query : "");
        if (location.hash === target) render(); else location.hash = target;
    }
    function render(state) {
        const r = route(), p = r.params;
        const pages = {
            "/main": [mainPage, "main", "대시보드"],
            "/books": [bookList, "book", "도서 목록"],
            "/books/new": [bookForm, "book", "도서 등록"],
            "/books/edit": [bookForm, "book", "도서 수정"],
            "/students": [studentList, "student", "학생 목록"],
            "/students/new": [studentForm, "student", "학생 등록"],
            "/students/edit": [studentForm, "student", "학생 수정"],
            "/loans": [loanList, "loan", "대출 목록"]
        };
        const page = pages[r.path] || pages["/main"];
        document.querySelectorAll(".nav-link").forEach(function (link) {
            const active = link.dataset.menu === page[1];
            link.classList.toggle("active", active);
            if (active) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
        });
        document.title = page[2] + " | 도서 대출 관리 (데모)";
        app().innerHTML = page[0](p, state || {});
        flash = null;
        // js/app.js(원본)의 동작을 새로 그린 화면에 다시 연결한다. 검증 리스너가 먼저 붙어야 아래 submit 처리에서 결과를 볼 수 있다.
        ["setupMessages", "setupDueDate", "setupConfirmButtons", "setupFormValidation", "setupPhoneFormat", "setupStudentPicker"].forEach(function (name) {
            if (typeof window[name] === "function") window[name]();
        });
        bindForms(r);
        if (!state || !state.keepScroll) window.scrollTo(0, 0);
    }

    function flashHtml() {
        return flash ? '<p class="message message-' + flash.type + '" data-dismissible><span>' + flash.html + "</span></p>" : "";
    }
    function errorHtml(error) { return error ? '<p class="message message-error">' + esc(error) + "</p>" : ""; }
    function field(errors, name) { return errors && errors[name] ? errors[name] : ""; }
    function invalid(errors, name) { return errors && errors[name] ? " invalid" : ""; }
    function ariaInvalid(errors, name) { return errors && errors[name] ? ' aria-invalid="true"' : ""; }
    function countLabel(keyword, n, unit) { return (keyword ? "‘" + esc(keyword) + "’ 검색 결과 · " : "") + n + unit; }

    function loanBadge(l) {
        if (l.returnYn === "Y") return '<span class="badge badge-secondary">반납 완료</span>';
        if (l.overdue) return '<span class="badge badge-danger">연체 ' + l.overdueDays + "일</span>";
        return '<span class="badge badge-warning">대출 중</span>';
    }

    // ---------- 대시보드 ----------
    function mainPage() {
        const books = activeBooks(), t = today();
        const total = books.reduce(function (n, b) { return n + b.totalQty; }, 0);
        const avail = books.reduce(function (n, b) { return n + b.availQty; }, 0);
        const loaned = db.loans.filter(function (l) { return l.returnYn === "N"; }).length;
        const overdue = db.loans.filter(function (l) { return l.returnYn === "N" && l.dueDate < t; }).length;
        const recent = loansSorted().slice(0, 5);
        const fmt = function (n) { return n.toLocaleString("ko-KR"); };
        return '<div class="page-heading"><div><h1 class="page-title">대시보드</h1><p class="page-description">도서와 학생, 대출 현황을 한눈에 확인합니다. 카드를 누르면 해당 목록으로 이동합니다.</p></div></div>'
            + '<div class="card-grid">'
            + '<a class="card card-blue" href="#/books"><div class="stat-label">전체 도서</div><div class="stat-value">' + fmt(total) + '<span class="stat-unit">권</span></div><div class="stat-foot">보유 권수 합계</div></a>'
            + '<a class="card card-green" href="#/books"><div class="stat-label">대출 가능</div><div class="stat-value">' + fmt(avail) + '<span class="stat-unit">권</span></div><div class="stat-foot">지금 빌릴 수 있는 권수</div></a>'
            + '<a class="card card-orange" href="#/loans?status=UNRETURNED"><div class="stat-label">대출 중</div><div class="stat-value">' + fmt(loaned) + '<span class="stat-unit">권</span></div><div class="stat-foot">반납되지 않은 대출</div></a>'
            + '<a class="card card-red' + (overdue > 0 ? " has-alert" : "") + '" href="#/loans?status=OVERDUE"><div class="stat-label">연체 도서</div><div class="stat-value">' + fmt(overdue) + '<span class="stat-unit">권</span></div><div class="stat-foot">' + (overdue > 0 ? '<span class="text-danger">반납 독촉이 필요합니다</span>' : "연체 없음") + "</div></a>"
            + "</div>"
            + '<section class="panel"><div class="panel-header"><h2 class="panel-title">최근 대출 내역</h2><a class="button button-small button-ghost" href="#/loans">전체 보기 →</a></div><div class="table-wrap"><table class="data-table">'
            + "<thead><tr><th>도서</th><th>학생</th><th>대출일</th><th>상태</th></tr></thead><tbody>"
            + (recent.length ? recent.map(function (l) {
                return "<tr" + (l.overdue ? ' class="row-overdue"' : "") + ">"
                    + '<td><span class="cell-main">' + esc(l.bookTitle) + '</span><span class="cell-sub"><span class="code">' + esc(l.bookId) + "</span></span></td>"
                    + '<td><span class="cell-main">' + esc(l.studentName) + '</span><span class="cell-sub"><span class="card-no">' + esc(l.cardNo) + "</span></span></td>"
                    + "<td>" + esc(l.loanDate) + "</td><td>" + loanBadge(l) + "</td></tr>";
            }).join("") : '<tr><td colspan="4" class="empty-state">최근 대출 내역이 없습니다.<br><a class="button button-primary" href="#/loans">첫 대출 등록하기</a></td></tr>')
            + "</tbody></table></div></section>"
            + '<section class="panel"><div class="panel-header"><h2 class="panel-title">바로가기</h2></div><div class="panel-content quick-links">'
            + '<a class="quick-link" href="#/loans"><strong>대출 등록</strong><span>대출 번호나 이름으로 학생을 찾아 도서를 빌려 줍니다.</span></a>'
            + '<a class="quick-link" href="#/students/new"><strong>학생 등록</strong><span>등록하면 대출 번호가 자동으로 부여됩니다.</span></a>'
            + '<a class="quick-link" href="#/books/new"><strong>도서 등록</strong><span>분류번호(KDC)로 도서 코드를 만듭니다.</span></a>'
            + "</div></section>";
    }

    // ---------- 도서 ----------
    function bookList(p, state) {
        const keyword = (p.get("keyword") || "").trim();
        const books = activeBooks().filter(function (b) { return !keyword || b.title.toLowerCase().indexOf(keyword.toLowerCase()) >= 0; });
        return '<div class="page-heading"><div><h1 class="page-title">도서 목록</h1><p class="page-description">등록된 도서를 확인하고 검색하거나 관리합니다.</p></div>'
            + '<div class="page-actions"><a class="button button-primary" href="#/books/new">+ 도서 등록</a></div></div>'
            + flashHtml() + errorHtml(state.error)
            + '<div class="toolbar"><form class="search-form" data-route="/books" role="search">'
            + '<label class="sr-only" for="keyword">도서명 검색</label><input class="search-input" id="keyword" name="keyword" type="search" placeholder="도서명 검색" value="' + esc(keyword) + '">'
            + '<button class="button button-primary" type="submit">검색</button>'
            + (keyword ? '<a class="button button-ghost" href="#/books">초기화</a>' : "") + "</form></div>"
            + '<section class="panel"><div class="panel-header"><h2 class="panel-title">도서 목록</h2><span class="panel-count">' + countLabel(keyword, books.length, "종") + '</span></div><div class="table-wrap"><table class="data-table">'
            + '<thead><tr><th>도서 코드</th><th>도서명</th><th class="col-optional">저자</th><th class="col-optional">출판사</th><th>대출 가능 / 전체</th><th>상태</th><th>관리</th></tr></thead><tbody>'
            + (books.length ? books.map(function (b) {
                return '<tr><td><span class="code">' + esc(b.bookId) + '</span></td><td><span class="cell-main">' + esc(b.title) + "</span></td>"
                    + '<td class="col-optional">' + esc(b.author) + '</td><td class="col-optional">' + esc(b.publisher || "-") + "</td>"
                    + "<td>" + b.availQty + " / " + b.totalQty + "</td>"
                    + "<td>" + (b.availQty > 0 ? '<span class="badge badge-success">대출 가능</span>' : '<span class="badge badge-warning">모두 대출 중</span>') + "</td>"
                    + '<td><div class="cell-actions"><a class="button button-small button-secondary" href="#/books/edit?id=' + encodeURIComponent(b.bookId) + '">수정</a>'
                    + '<form data-action="book-delete"><input type="hidden" name="bookId" value="' + esc(b.bookId) + '"><button class="button button-small button-danger" type="submit" data-confirm="‘' + esc(b.title) + '’ 도서를 삭제할까요?">삭제</button></form></div></td></tr>';
            }).join("") : '<tr><td colspan="7" class="empty-state">' + (keyword ? "검색 결과가 없습니다." : '등록된 도서가 없습니다.<br><a class="button button-primary" href="#/books/new">도서 등록하기</a>') + "</td></tr>")
            + "</tbody></table></div></section>";
    }

    function bookForm(p, state) {
        const editing = route().path === "/books/edit";
        let book = state.book;
        if (!book && editing) {
            book = db.books.find(function (b) { return b.bookId === p.get("id") && b.useYn === "Y"; });
            if (!book) { setTimeout(function () { go("/books"); }, 0); return ""; }
        }
        book = book || {};
        const e = state.errors || {};
        const qty = state.totalQtyInput != null ? state.totalQtyInput : (book.totalQty > 0 ? book.totalQty : "");
        return '<div class="page-heading"><div><h1 class="page-title">' + (editing ? "도서 수정" : "도서 등록") + '</h1><p class="page-description">' + (editing ? "등록된 도서 정보를 수정합니다." : "새로운 도서 정보를 입력합니다.") + "</p></div></div>"
            + errorHtml(state.error)
            + '<section class="panel"><div class="panel-header"><h2 class="panel-title">도서 정보</h2></div><div class="panel-content">'
            + '<form data-action="book-save" data-disable-submit novalidate>'
            + (editing
                ? '<input type="hidden" name="bookId" value="' + esc(book.bookId) + '"><div class="form-group"><label for="bookCode">도서 코드</label><input class="form-input" id="bookCode" value="' + esc(book.bookId) + '" readonly aria-readonly="true"><span class="text-muted">도서 코드는 등록 후 바꿀 수 없습니다.</span></div>'
                : '<div class="form-group' + invalid(e, "kdc") + '"><label for="kdc">분류번호 <span>*</span></label><input class="form-input" id="kdc" name="kdc" maxlength="3" inputmode="numeric" placeholder="KDC 3자리 (예: 813)" data-validate="kdc" required aria-describedby="kdc-error"' + ariaInvalid(e, "kdc") + ' value="' + esc(state.kdc || "") + '"><span class="form-error" id="kdc-error">' + esc(field(e, "kdc")) + "</span></div>")
            + textField(e, "title", "도서명", 300, "도서명을 입력하세요", true, book.title)
            + textField(e, "author", "저자", 100, "저자를 입력하세요", true, book.author)
            + textField(e, "publisher", "출판사", 100, "출판사를 입력하세요 (선택)", false, book.publisher)
            + '<div class="form-group' + invalid(e, "totalQty") + '"><label for="totalQty">전체 수량 <span>*</span></label><input class="form-input" id="totalQty" name="totalQty" type="number" min="1" max="999" placeholder="1~999" data-validate="quantity" required aria-describedby="totalQty-error"' + ariaInvalid(e, "totalQty") + ' value="' + esc(qty) + '"><span class="form-error" id="totalQty-error">' + esc(field(e, "totalQty")) + "</span></div>"
            + '<div class="form-actions"><a class="button button-secondary" href="#/books">취소</a><button class="button button-primary" type="submit">' + (editing ? "수정 저장" : "도서 등록") + "</button></div>"
            + "</form></div></section>";
    }
    function textField(e, name, label, max, placeholder, required, value) {
        return '<div class="form-group' + invalid(e, name) + '"><label for="' + name + '">' + label + (required ? " <span>*</span>" : "") + "</label>"
            + '<input class="form-input" id="' + name + '" name="' + name + '" maxlength="' + max + '" placeholder="' + placeholder + '"' + (required ? ' data-validate="required" required' : "")
            + ' aria-describedby="' + name + '-error"' + ariaInvalid(e, name) + ' value="' + esc(value || "") + '"><span class="form-error" id="' + name + '-error">' + esc(field(e, name)) + "</span></div>";
    }

    // BookServlet.save + BookDAO.insert/update 와 같은 검증과 규칙
    function saveBook(data) {
        const editing = data.has("bookId");
        const book = { bookId: data.get("bookId"), title: (data.get("title") || "").trim(), author: (data.get("author") || "").trim(), publisher: (data.get("publisher") || "").trim() };
        const kdc = data.get("kdc"), quantity = (data.get("totalQty") || "").trim(), errors = {};
        if (!editing && !/^[0-9]{3}$/.test(kdc || "")) errors.kdc = "분류번호는 숫자 3자리로 입력하세요.";
        checkText(errors, "title", book.title, "제목", 300, true);
        checkText(errors, "author", book.author, "저자", 100, true);
        checkText(errors, "publisher", book.publisher, "출판사", 100, false);
        if (!/^[0-9]{1,3}$/.test(quantity) || Number(quantity) < 1) errors.totalQty = "보유 권수는 1~999 정수로 입력하세요.";
        book.totalQty = Number(quantity);
        const back = { book: book, errors: errors, kdc: kdc, totalQtyInput: data.get("totalQty") };
        if (Object.keys(errors).length) return render(Object.assign(back, { keepScroll: true }));
        if (editing) {
            const saved = db.books.find(function (b) { return b.bookId === book.bookId && b.useYn === "Y"; });
            const loaned = saved ? saved.totalQty - saved.availQty : 0;
            if (!saved || book.totalQty < loaned) return render(Object.assign(back, { error: "도서가 없거나 전체 수량이 현재 대출 수량보다 적습니다." }));
            Object.assign(saved, { title: book.title, author: book.author, publisher: book.publisher || null, totalQty: book.totalQty, availQty: book.totalQty - loaned });
            flash = { type: "success", html: "도서 정보가 수정되었습니다." };
        } else {
            // 같은 분류의 최대 일련번호 + 1 (삭제한 도서 번호도 포함해서 재사용하지 않는다)
            const serial = db.books.filter(function (b) { return b.bookId.slice(0, 3) === kdc; })
                .reduce(function (max, b) { return Math.max(max, Number(b.bookId.slice(4))); }, 0) + 1;
            if (serial > 999) { errors.kdc = "이 분류의 도서 일련번호가 모두 사용되었습니다."; return render(back); }
            db.books.push({ bookId: kdc + "-" + pad(serial, 3), title: book.title, author: book.author, publisher: book.publisher || null,
                totalQty: book.totalQty, availQty: book.totalQty, useYn: "Y", regDate: today(), order: db.books.length });
            flash = { type: "success", html: "도서가 등록되었습니다." };
        }
        save(db);
        go("/books");
    }
    function deleteBook(data) {
        const book = db.books.find(function (b) { return b.bookId === data.get("bookId") && b.useYn === "Y"; });
        if (!book || book.availQty !== book.totalQty) return render({ error: "도서가 없거나 대출 중인 도서라 삭제할 수 없습니다.", keepScroll: true });
        book.useYn = "N"; save(db);
        flash = { type: "success", html: "도서가 삭제되었습니다." };
        render({ keepScroll: true });
    }

    // ---------- 학생 ----------
    function studentList(p, state) {
        const keyword = (p.get("keyword") || "").trim(), highlight = state.highlight;
        const students = db.students.filter(function (s) {
            return s.useYn === "Y" && (!keyword || s.studentName.toLowerCase().indexOf(keyword.toLowerCase()) >= 0 || s.cardNo.indexOf(keyword) >= 0);
        }).sort(function (a, b) { return a.regDate === b.regDate ? b.studentId - a.studentId : (a.regDate < b.regDate ? 1 : -1); }).map(studentStatus);
        return '<div class="page-heading"><div><h1 class="page-title">학생 목록</h1><p class="page-description">학생은 <strong>대출 번호 + 이름</strong>으로 구분합니다. 대출 번호는 등록할 때 자동으로 부여됩니다.</p></div>'
            + '<div class="page-actions"><a class="button button-primary" href="#/students/new">+ 학생 등록</a></div></div>'
            + flashHtml() + errorHtml(state.error)
            + '<div class="toolbar"><form class="search-form" data-route="/students" role="search">'
            + '<label class="sr-only" for="keyword">대출 번호 또는 학생 이름 검색</label><input class="search-input" id="keyword" name="keyword" type="search" placeholder="대출 번호 또는 이름 (예: 2026-0003, 김민준)" value="' + esc(keyword) + '">'
            + '<button class="button button-primary" type="submit">검색</button>' + (keyword ? '<a class="button button-ghost" href="#/students">초기화</a>' : "") + "</form></div>"
            + '<section class="panel"><div class="panel-header"><h2 class="panel-title">학생 목록</h2><span class="panel-count">' + countLabel(keyword, students.length, "명") + '</span></div><div class="table-wrap"><table class="data-table">'
            + '<thead><tr><th>대출 번호</th><th>이름</th><th class="col-optional">연락처</th><th>상태</th><th>대출 현황</th><th>관리</th></tr></thead><tbody>'
            + (students.length ? students.map(function (s) {
                let status;
                if (s.penalized) status = '<span class="badge badge-danger">대출 정지</span><span class="loan-count">' + esc(s.penaltyEndDate) + "부터 대출 가능</span>";
                else if (s.overdueCount > 0) status = '<span class="badge badge-warning">연체 중</span><span class="loan-count">연체 ' + s.overdueCount + "권</span>";
                else status = '<span class="badge badge-success">이용 가능</span>';
                let meter = "";
                for (let i = 1; i <= MAX_LOAN_COUNT; i++) meter += '<i class="' + (i <= s.loanCount ? "on" : "") + '"></i>';
                return "<tr" + (highlight === s.cardNo ? ' class="row-highlight"' : "") + '><td><span class="card-no">' + esc(s.cardNo) + "</span></td>"
                    + '<td><span class="cell-main">' + esc(s.studentName) + '</span></td><td class="col-optional">' + esc(s.phone || "-") + "</td>"
                    + "<td>" + status + "</td>"
                    + "<td>" + s.loanCount + " / " + MAX_LOAN_COUNT + '권<span class="meter' + (s.loanCount >= MAX_LOAN_COUNT ? " full" : "") + '" aria-hidden="true">' + meter + "</span></td>"
                    + '<td><div class="cell-actions"><a class="button button-small button-secondary" href="#/students/edit?id=' + s.studentId + '">수정</a>'
                    + '<form data-action="student-delete"><input type="hidden" name="studentId" value="' + s.studentId + '"><button class="button button-small button-danger" type="submit" data-confirm="' + esc(s.cardNo + " " + s.studentName) + ' 학생을 삭제할까요?">삭제</button></form></div></td></tr>';
            }).join("") : '<tr><td colspan="6" class="empty-state">' + (keyword ? "검색 결과가 없습니다. 대출 번호 일부(예: 0003)나 이름으로 다시 검색해 보세요." : '등록된 학생이 없습니다.<br><a class="button button-primary" href="#/students/new">학생 등록하기</a>') + "</td></tr>")
            + "</tbody></table></div></section>";
    }

    function studentForm(p, state) {
        const editing = route().path === "/students/edit";
        let student = state.student;
        if (!student && editing) {
            student = db.students.find(function (s) { return s.studentId === Number(p.get("id")) && s.useYn === "Y"; });
            if (!student) { setTimeout(function () { go("/students"); }, 0); return ""; }
        }
        student = student || {};
        const e = state.errors || {};
        return '<div class="page-heading"><div><h1 class="page-title">' + (editing ? "학생 수정" : "학생 등록") + '</h1><p class="page-description">' + (editing ? "등록된 학생 정보를 수정합니다." : "도서 대출을 이용할 학생 정보를 입력합니다.") + "</p></div></div>"
            + errorHtml(state.error)
            + '<section class="panel"><div class="panel-header"><h2 class="panel-title">학생 정보</h2></div><div class="panel-content">'
            + '<form data-action="student-save" data-disable-submit novalidate>'
            + (editing ? '<input type="hidden" name="studentId" value="' + student.studentId + '">' : "")
            + '<div class="form-group"><label id="cardNo-label">대출 번호</label><div class="readonly-box" aria-labelledby="cardNo-label">'
            + (editing ? '<span class="card-no">' + esc(student.cardNo) + '</span><span class="text-muted">대출 번호는 등록 후 바꿀 수 없습니다.</span>'
                : '<span class="text-muted">등록하면 <strong>등록연도-순번</strong> 형식(예: ' + esc(cardNo(today().slice(0, 4), db.seqStudent + 1)) + ")으로 자동 부여됩니다.</span>")
            + "</div></div>"
            + '<div class="form-group' + invalid(e, "studentName") + '"><label for="studentName">이름 <span>*</span></label><input class="form-input" id="studentName" name="studentName" maxlength="30" placeholder="학생 이름" autocomplete="off" data-validate="required" required aria-describedby="studentName-error"' + ariaInvalid(e, "studentName") + ' value="' + esc(student.studentName) + '"><span class="form-error" id="studentName-error">' + esc(field(e, "studentName")) + "</span></div>"
            + '<div class="form-group' + invalid(e, "phone") + '"><label for="phone">연락처</label><input class="form-input" id="phone" name="phone" type="tel" maxlength="13" inputmode="numeric" placeholder="01012345678 처럼 숫자만 입력해도 됩니다 (선택)" autocomplete="off" data-validate="phone" aria-describedby="phone-error"' + ariaInvalid(e, "phone") + ' value="' + esc(student.phone) + '"><span class="form-error" id="phone-error">' + esc(field(e, "phone")) + "</span></div>"
            + '<div class="form-actions"><a class="button button-secondary" href="#/students">취소</a><button class="button button-primary" type="submit">' + (editing ? "수정 저장" : "학생 등록") + "</button></div>"
            + "</form></div></section>";
    }

    // StudentServlet.save + StudentDAO.insert/update 와 같은 검증과 규칙
    function saveStudent(data) {
        const editing = data.has("studentId");
        const input = { studentName: (data.get("studentName") || "").trim(), phone: (data.get("phone") || "").trim() };
        const errors = {};
        checkText(errors, "studentName", input.studentName, "이름", 30, true);
        if (input.phone) {
            if (length(input.phone) > 13) errors.phone = "연락처는 13자 이하로 입력하세요.";
            else if (!/^01[016789]-[0-9]{3,4}-[0-9]{4}$/.test(input.phone)) errors.phone = "연락처는 010-1234-5678 형식으로 입력하세요.";
        }
        if (editing) {
            const saved = db.students.find(function (s) { return s.studentId === Number(data.get("studentId")) && s.useYn === "Y"; });
            if (!saved) return go("/students");
            if (Object.keys(errors).length) return render({ student: Object.assign({}, saved, input), errors: errors, keepScroll: true });
            saved.studentName = input.studentName; saved.phone = input.phone || null;
            flash = { type: "success", html: "학생 정보가 수정되었습니다." };
            save(db);
            return go("/students");
        }
        if (Object.keys(errors).length) return render({ student: input, errors: errors, keepScroll: true });
        const id = ++db.seqStudent, no = cardNo(today().slice(0, 4), id);
        db.students.push({ studentId: id, cardNo: no, studentName: input.studentName, phone: input.phone || null, useYn: "Y", regDate: today(), penaltyEndDate: null });
        save(db);
        flash = { type: "success", html: "학생이 등록되었습니다. 부여된 대출 번호는 <strong>" + esc(no) + "</strong>입니다." };
        if (location.hash === "#/students") render({ highlight: no }); else { pendingHighlight = no; location.hash = "#/students"; }
    }
    let pendingHighlight = null;
    function deleteStudent(data) {
        const id = Number(data.get("studentId"));
        const student = db.students.find(function (s) { return s.studentId === id && s.useYn === "Y"; });
        if (!student) return render({ error: "학생을 찾을 수 없거나 이미 삭제되었습니다.", keepScroll: true });
        if (db.loans.some(function (l) { return l.studentId === id && l.returnYn === "N"; })) {
            return render({ error: "미반납 대출이 있는 학생은 삭제할 수 없습니다. 반납 처리 후 다시 시도하세요.", keepScroll: true });
        }
        student.useYn = "N"; save(db);
        flash = { type: "success", html: "학생이 삭제되었습니다." };
        render({ keepScroll: true });
    }

    // ---------- 대출 ----------
    function loanList(p, state) {
        const keyword = (p.get("keyword") || "").trim(), lower = keyword.toLowerCase();
        const status = ["ALL", "UNRETURNED", "OVERDUE", "RETURNED"].indexOf(p.get("status")) >= 0 ? p.get("status") : "ALL";
        const loans = loansSorted().filter(function (l) {
            if (status === "UNRETURNED" && l.returnYn !== "N") return false;
            if (status === "OVERDUE" && !l.overdue) return false;
            if (status === "RETURNED" && l.returnYn !== "Y") return false;
            return !keyword || l.studentName.toLowerCase().indexOf(lower) >= 0 || l.cardNo.indexOf(keyword) >= 0 || l.bookTitle.toLowerCase().indexOf(lower) >= 0;
        });
        const students = activeStudents().sort(function (a, b) { return a.studentId - b.studentId; });
        const books = db.books.filter(function (b) { return b.useYn === "Y" && b.availQty > 0; })
            .sort(function (a, b) { return a.title.localeCompare(b.title, "ko") || (a.bookId < b.bookId ? -1 : 1); });
        const form = state.form || {};
        const options = students.map(function (s) {
            let st, label, note;
            if (s.penalized) { st = "penalized"; label = "대출 정지"; note = "대출 정지 중입니다. " + s.penaltyEndDate + "부터 대출할 수 있습니다."; }
            else if (s.overdueCount > 0) { st = "overdue"; label = "연체 중"; note = "연체 중인 도서 " + s.overdueCount + "권을 먼저 반납해야 대출할 수 있습니다."; }
            else if (s.loanCount >= MAX_LOAN_COUNT) { st = "limit"; label = "한도 초과 " + s.loanCount + "/" + MAX_LOAN_COUNT; note = "최대 대출 권수(" + MAX_LOAN_COUNT + "권)를 모두 빌린 상태입니다."; }
            else { st = "ok"; label = "대출 " + s.loanCount + "/" + MAX_LOAN_COUNT; note = "대출할 수 있습니다. 현재 " + s.loanCount + "권 대출 중 · " + (MAX_LOAN_COUNT - s.loanCount) + "권 더 빌릴 수 있습니다."; }
            return '<option value="' + s.studentId + '" data-state="' + st + '" data-note="' + esc(note) + '" data-search="' + esc((s.cardNo + " " + s.studentName).toLowerCase()) + '"'
                + (String(form.studentId) === String(s.studentId) ? " selected" : "") + ">" + esc(s.cardNo + " " + s.studentName + " · " + label) + "</option>";
        }).join("");
        const tabs = [["ALL", "전체"], ["UNRETURNED", "대출 중"], ["OVERDUE", "연체"], ["RETURNED", "반납 완료"]].map(function (t) {
            return '<button class="tab' + (status === t[0] ? " active" : "") + '" type="submit" name="status" value="' + t[0] + '" aria-pressed="' + (status === t[0]) + '">' + t[1] + "</button>";
        }).join("");
        return '<div class="page-heading"><div><h1 class="page-title">대출 목록</h1><p class="page-description">대출을 등록하고 기존 대출 내역과 반납 상태를 확인합니다.</p></div></div>'
            + flashHtml() + errorHtml(state.error)
            + '<section class="panel" id="borrow"><div class="panel-header"><h2 class="panel-title">도서 대출 등록</h2><span class="panel-count">1인 최대 ' + MAX_LOAN_COUNT + "권 · 대출 정지·연체 중이면 대출 불가</span></div><div class=\"panel-content\">"
            + '<form data-action="borrow" data-disable-submit novalidate><div class="form-grid">'
            + '<div class="form-group"><label for="studentId">학생 <span>*</span></label><div class="field-stack">'
            + '<label class="sr-only" for="studentFilter">대출 번호 또는 이름으로 학생 찾기</label><input class="form-input" id="studentFilter" type="search" placeholder="대출 번호 또는 이름으로 찾기" autocomplete="off" aria-describedby="studentFilter-count">'
            + '<select class="form-select" id="studentId" name="studentId" data-validate="required" required aria-describedby="studentId-hint studentId-error"><option value="">학생을 선택하세요</option>' + options + "</select>"
            + '<span class="text-muted" id="studentFilter-count" aria-live="polite"></span></div>'
            + '<span class="field-hint" id="studentId-hint" aria-live="polite"></span><span class="form-error" id="studentId-error"></span></div>'
            + '<div class="form-group"><label for="bookId">도서 <span>*</span></label><select class="form-select" id="bookId" name="bookId" data-validate="required" required aria-describedby="bookId-error"><option value="">도서를 선택하세요</option>'
            + books.map(function (b) { return '<option value="' + esc(b.bookId) + '"' + (form.bookId === b.bookId ? " selected" : "") + ">[" + esc(b.bookId) + "] " + esc(b.title) + " (대출 가능 " + b.availQty + "권)</option>"; }).join("")
            + '</select><span class="form-error" id="bookId-error"></span></div>'
            + '<div class="form-group"><label for="dueDate">반납 예정일 <span>*</span></label><input class="form-input" type="date" id="dueDate" name="dueDate" data-validate="required" required aria-describedby="dueDate-error" value="' + esc(form.dueDate || "") + '">'
            + '<div class="chips" role="group" aria-label="반납 예정일 빠르게 고르기"><button class="chip" type="button" data-due-days="7">1주</button><button class="chip" type="button" data-due-days="14">2주</button><button class="chip" type="button" data-due-days="21">3주</button></div>'
            + '<span class="form-error" id="dueDate-error"></span></div>'
            + '</div><div class="form-actions"><button class="button button-primary" type="submit">대출 등록</button></div></form></div></section>'
            + '<div class="toolbar"><form class="tabs" data-route="/loans" role="group" aria-label="대출 상태">' + (keyword ? '<input type="hidden" name="keyword" value="' + esc(keyword) + '">' : "") + tabs + "</form>"
            + '<form class="search-form" data-route="/loans" role="search"><input type="hidden" name="status" value="' + status + '">'
            + '<label class="sr-only" for="keyword">도서명, 학생 이름 또는 대출 번호 검색</label><input class="search-input" id="keyword" name="keyword" type="search" placeholder="도서명, 학생 이름 또는 대출 번호" value="' + esc(keyword) + '">'
            + '<button class="button button-primary" type="submit">검색</button>' + (keyword ? '<a class="button button-ghost" href="#/loans?status=' + status + '">초기화</a>' : "") + "</form></div>"
            + '<section class="panel"><div class="panel-header"><h2 class="panel-title">대출 내역</h2><span class="panel-count">' + countLabel(keyword, loans.length, "건") + '</span></div><div class="table-wrap"><table class="data-table">'
            + '<thead><tr><th>도서</th><th>학생</th><th class="col-optional">대출일</th><th>반납 예정일</th><th>상태</th><th>관리</th></tr></thead><tbody>'
            + (loans.length ? loans.map(function (l) {
                return "<tr" + (l.overdue ? ' class="row-overdue"' : "") + ">"
                    + '<td><span class="cell-main">' + esc(l.bookTitle) + '</span><span class="cell-sub"><span class="code">' + esc(l.bookId) + "</span></span></td>"
                    + '<td><span class="cell-main">' + esc(l.studentName) + '</span><span class="cell-sub"><span class="card-no">' + esc(l.cardNo) + "</span></span></td>"
                    + '<td class="col-optional">' + esc(l.loanDate) + "</td>"
                    + "<td>" + esc(l.dueDate) + (l.returnYn === "Y" ? '<span class="cell-sub">반납 ' + esc(l.returnDate) + "</span>" : "") + "</td>"
                    + "<td>" + loanBadge(l) + "</td>"
                    + "<td>" + (l.returnYn === "Y" ? '<span class="text-muted">처리 완료</span>'
                        : '<form data-action="return"><input type="hidden" name="loanId" value="' + l.loanId + '"><button class="button button-small button-primary" type="submit" data-confirm="‘' + esc(l.bookTitle) + "’ (" + esc(l.cardNo + " " + l.studentName) + ') 반납을 처리할까요?">반납 처리</button></form>')
                    + "</td></tr>";
            }).join("") : '<tr><td colspan="6" class="empty-state">' + (keyword || status !== "ALL" ? "조건에 맞는 대출 내역이 없습니다." : "대출 내역이 없습니다. 위에서 첫 대출을 등록해 보세요.") + "</td></tr>")
            + "</tbody></table></div></section>";
    }

    // LoanServlet.borrow + LoanDAO.borrow 와 같은 확인 순서 (contract §8-2)
    function borrow(data) {
        const studentId = Number(data.get("studentId")), bookId = data.get("bookId"), dueDate = data.get("dueDate") || "";
        const form = { studentId: data.get("studentId"), bookId: bookId, dueDate: dueDate };
        const fail = function (error) { render({ error: error, form: form }); };
        if (!studentId || !/^[0-9]{3}-[0-9]{3}$/.test(bookId || "") || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dueDate)) return fail("학생, 도서, 반납 예정일을 확인하세요.");
        if (dueDate < today()) return fail("반납 예정일은 오늘 이후여야 합니다.");
        const raw = db.students.find(function (s) { return s.studentId === studentId; });
        if (!raw || raw.useYn !== "Y") return fail("학생이 없거나 이용 중지 상태입니다.");
        const s = studentStatus(raw);
        if (s.penalized) return fail("대출 정지 기간에는 대출할 수 없습니다.");
        if (s.overdueCount > 0) return fail("연체 중인 도서를 먼저 반납하세요.");
        if (s.loanCount >= MAX_LOAN_COUNT) return fail("미반납 도서가 최대 대출 권수에 도달했습니다.");
        const book = db.books.find(function (b) { return b.bookId === bookId && b.useYn === "Y" && b.availQty > 0; });
        if (!book) return fail("대출 가능한 재고가 없거나 이용 중지된 도서입니다.");
        book.availQty -= 1;
        db.loans.push({ loanId: ++db.seqLoan, studentId: studentId, bookId: bookId, loanDate: today(), dueDate: dueDate, returnYn: "N", returnDate: null });
        save(db);
        flash = { type: "success", html: "대출이 등록되었습니다." };
        go("/loans");
    }

    // LoanDAO.returnLoan: 반납 → 재고 +1 → 연체일수만큼 대출 정지 누적
    function returnLoan(data) {
        const loan = db.loans.find(function (l) { return l.loanId === Number(data.get("loanId")); });
        if (!loan) return render({ error: "해당 대출 기록을 찾을 수 없습니다.", keepScroll: true });
        if (loan.returnYn === "Y") { flash = { type: "info", html: "이미 반납 처리된 대출입니다." }; return render({ keepScroll: true }); }
        const t = today();
        loan.returnYn = "Y"; loan.returnDate = t;
        db.books.find(function (b) { return b.bookId === loan.bookId; }).availQty += 1;
        const days = Math.max(0, diffDays(t, loan.dueDate));
        if (days > 0) {
            const student = db.students.find(function (s) { return s.studentId === loan.studentId; });
            student.penaltyEndDate = addDays(maxDate(student.penaltyEndDate || t, t), days);
            flash = { type: "info", html: "반납 처리되었습니다. 연체 <strong>" + days + "일</strong>이라 " + days + "일간 대출 정지가 추가됩니다." };
        } else {
            flash = { type: "success", html: "반납 처리되었습니다." };
        }
        save(db);
        render({ keepScroll: true });
    }

    function checkText(errors, name, input, label, max, required) {
        if (required && input === "") errors[name] = label + "을(를) 입력하세요.";
        else if (length(input) > max) errors[name] = label + "은(는) " + max + "자 이하로 입력하세요.";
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
                ({ "book-save": saveBook, "book-delete": deleteBook, "student-save": saveStudent, "student-delete": deleteStudent, borrow: borrow, "return": returnLoan })[form.dataset.action](data);
            });
        });
    }

    window.addEventListener("hashchange", function () {
        if (pendingHighlight) { const h = pendingHighlight; pendingHighlight = null; return render({ highlight: h }); }
        render();
    });
    document.addEventListener("DOMContentLoaded", function () {
        document.getElementById("demo-reset").addEventListener("click", function () {
            if (!confirm("입력한 내용을 지우고 샘플 데이터로 되돌릴까요?")) return;
            db = seed(); save(db);
            flash = { type: "info", html: "샘플 데이터로 초기화했습니다." };
            go("/main");
        });
        render();
    });
})();
