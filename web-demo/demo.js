/*
 * Book On 데모 (Vercel 정적 배포용)
 * 실제 서비스(JSP·Servlet·Oracle)의 화면과 규칙(docs/contract.md)을 브라우저 안에서 그대로 따라 한다.
 * - 데이터: localStorage. 처음 열면 sample-data.js(= sql/02 + sql/04)를 오늘 날짜 기준으로 펼친다.
 * - 화면: JSP와 같은 마크업·클래스·문구를 쓰고, 공통 동작은 js/app.js(원본)의 함수를 다시 호출한다.
 * - 규칙: 대출 번호(등록연도-순번), 최대 3권, 대출 정지·연체·한도·재고 확인 순서, 연체 반납 시 정지 누적, 15건씩 페이지.
 */
(function () {
    "use strict";

    const STORAGE_KEY = "bookon-demo-v5";
    const MAX_LOAN_COUNT = 3;
    const PAGE_SIZE = 15, PAGE_WINDOW = 2; // Pager.java 와 같은 값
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
    // 받침에 맞춰 조사를 붙인다 (Korean.josa 와 같은 규칙)
    function josa(word, withFinal, withoutFinal) {
        const code = word.charCodeAt(word.length - 1);
        return word + (code >= 0xAC00 && code <= 0xD7A3 && (code - 0xAC00) % 28 !== 0 ? withFinal : withoutFinal);
    }

    // ---------- 데이터 ----------
    function seed() {
        const sample = window.BOOKON_SAMPLE, t = today(), d = function (n) { return addDays(t, n); };
        const db = { seqStudent: 0, seqLoan: 0, students: [], books: [], loans: [] };
        sample.students.forEach(function (s) {
            const id = ++db.seqStudent, regDate = d(s.reg);
            db.students.push({ studentId: id, cardNo: cardNo(regDate.slice(0, 4), id), studentName: s.name, phone: s.phone,
                useYn: s.useYn, regDate: regDate, penaltyEndDate: s.penalty == null ? null : d(s.penalty) });
        });
        sample.books.forEach(function (b) {
            db.books.push({ bookId: b.bookId, title: b.title, author: b.author, publisher: b.publisher, totalQty: b.totalQty, availQty: b.availQty, useYn: b.useYn, regDate: d(b.reg) });
        });
        const byName = function (name) { return db.students.find(function (s) { return s.studentName === name; }).studentId; };
        sample.loans.forEach(function (l) {
            db.loans.push({ loanId: ++db.seqLoan, studentId: byName(l.student), bookId: l.bookId, loanDate: d(l.loan), dueDate: d(l.due),
                returnYn: l.ret == null ? "N" : "Y", returnDate: l.ret == null ? null : d(l.ret) });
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
    function save(db) { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); } catch (e) { /* 저장할 수 없으면 메모리에서만 */ } }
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
    // LoanDAO.findLoans: 대출일 최신순, 같으면 LOAN_ID 역순
    function loansSorted() {
        return db.loans.slice().sort(function (a, b) { return a.loanDate === b.loanDate ? b.loanId - a.loanId : (a.loanDate < b.loanDate ? 1 : -1); }).map(loanView);
    }
    // BookDAO.findAll: 등록일 최신순, 같으면 BOOK_ID 역순
    function activeBooks() {
        return db.books.filter(function (b) { return b.useYn === "Y"; })
            .sort(function (a, b) { return a.regDate === b.regDate ? (a.bookId < b.bookId ? 1 : -1) : (a.regDate < b.regDate ? 1 : -1); });
    }

    // Pager.of 와 같은 규칙: 숫자가 아니면 1페이지, 범위를 넘으면 마지막 페이지
    function paginate(all, pageParam) {
        const totalPages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
        const requested = /^[1-9][0-9]{0,4}$/.test(pageParam || "") ? Number(pageParam) : 1;
        const page = Math.min(Math.max(1, requested), totalPages);
        return { items: all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), page: page, totalPages: totalPages, totalCount: all.length,
            startPage: Math.max(1, page - PAGE_WINDOW), endPage: Math.min(totalPages, page + PAGE_WINDOW) };
    }
    // WEB-INF/include/pager.jspf 와 같은 마크업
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
    function go(path, params) {
        const query = params ? new URLSearchParams(Object.entries(params).filter(function (e) { return e[1] !== "" && e[1] != null; })).toString() : "";
        const target = "#" + path + (query ? "?" + query : "");
        if (location.hash === target) render(); else location.hash = target;
    }
    function render(state) {
        const r = route(), p = r.params;
        const pages = {
            "/main": [mainPage, "main", ""],
            "/books": [bookList, "book", "도서"],
            "/books/new": [bookForm, "book", "도서 등록"],
            "/books/edit": [bookForm, "book", "도서 수정"],
            "/students": [studentList, "student", "학생"],
            "/students/new": [studentForm, "student", "학생 등록"],
            "/students/edit": [studentForm, "student", "학생 수정"],
            "/loans": [loanList, "loan", "대출"]
        };
        const page = pages[r.path] || pages["/main"];
        document.querySelectorAll(".nav-link").forEach(function (link) {
            const active = link.dataset.menu === page[1];
            link.classList.toggle("active", active);
            if (active) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
        });
        document.title = page[2] ? page[2] + " | Book On" : "Book On";
        app().innerHTML = page[0](p, state || {});
        flash = null;
        // js/app.js(원본)의 동작을 새로 그린 화면에 다시 연결한다. 검증 리스너가 먼저 붙어야 아래 submit 처리에서 결과를 볼 수 있다.
        ["setupMessages", "setupDueDate", "setupConfirmButtons", "setupFormValidation", "setupPhoneFormat", "setupSelectFilters", "setupStudentHint"].forEach(function (name) {
            if (typeof window[name] === "function") window[name]();
        });
        bindForms();
        if (!state || !state.keepScroll) window.scrollTo(0, 0);
    }

    function flashHtml() {
        return flash ? '<p class="message message-' + flash.type + '" data-dismissible><span>' + flash.html + "</span></p>" : "";
    }
    function errorHtml(error) { return error ? '<p class="message message-error">' + esc(error) + "</p>" : ""; }
    function field(errors, name) { return errors && errors[name] ? errors[name] : ""; }
    function invalid(errors, name) { return errors && errors[name] ? " invalid" : ""; }
    function ariaInvalid(errors, name) { return errors && errors[name] ? ' aria-invalid="true"' : ""; }
    function heading(title, action) {
        return '<div class="page-heading"><h1 class="page-title">' + title + "</h1>" + (action ? '<div class="page-actions">' + action + "</div>" : "") + "</div>";
    }
    function searchForm(routePath, label, placeholder, keyword, hidden) {
        return '<form class="search-form" data-route="' + routePath + '" role="search">' + (hidden || "")
            + '<label class="sr-only" for="keyword">' + label + '</label><input class="search-input" id="keyword" name="keyword" type="search" placeholder="' + placeholder + '" value="' + esc(keyword) + '">'
            + '<button class="button button-secondary" type="submit">검색</button>'
            + (keyword ? '<a class="button button-ghost" href="#' + routePath + (hidden ? "?status=" + hidden.match(/value="([A-Z]+)"/)[1] : "") + '">초기화</a>' : "") + "</form>";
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
    function mainPage() {
        const books = activeBooks(), t = today();
        const total = books.reduce(function (n, b) { return n + b.totalQty; }, 0);
        const avail = books.reduce(function (n, b) { return n + b.availQty; }, 0);
        const loaned = db.loans.filter(function (l) { return l.returnYn === "N"; }).length;
        const overdue = db.loans.filter(function (l) { return l.returnYn === "N" && l.dueDate < t; }).length;
        const recent = loansSorted().slice(0, 5);
        const fmt = function (n) { return n.toLocaleString("ko-KR"); };
        const item = function (href, label, value, extra) { return '<a class="summary-item' + (extra || "") + '" href="' + href + '"><div class="summary-label">' + label + '</div><div class="summary-value">' + fmt(value) + "<small>권</small></div></a>"; };
        return heading("대출 현황", '<a class="button button-primary" href="#/loans">대출 등록</a>')
            + '<div class="summary">' + item("#/books", "보유 도서", total) + item("#/books", "대출 가능", avail)
            + item("#/loans?status=UNRETURNED", "대출 중", loaned) + item("#/loans?status=OVERDUE", "연체", overdue, overdue > 0 ? " alert" : "") + "</div>"
            + '<section class="panel"><div class="panel-header"><h2 class="panel-title">최근 대출</h2><a class="button button-small button-ghost" href="#/loans">전체 보기</a></div><div class="table-wrap"><table class="data-table">'
            + '<thead><tr><th>도서</th><th>대출 번호</th><th>이름</th><th class="col-optional">대출일</th><th>반납 예정일</th><th>상태</th></tr></thead><tbody>'
            + (recent.length ? recent.map(function (l) {
                return "<tr" + (l.overdue ? ' class="row-overdue"' : "") + ">" + loanCells(l) + '<td class="num">' + esc(l.dueDate) + "</td><td>" + loanBadge(l) + "</td></tr>";
            }).join("") : '<tr><td colspan="6" class="empty-state">대출 기록이 없습니다.</td></tr>')
            + "</tbody></table></div></section>";
    }

    // ---------- 도서 ----------
    function bookList(p, state) {
        const keyword = (p.get("keyword") || "").trim(), lower = keyword.toLowerCase();
        // BookDAO.search: 도서명·저자(대소문자 무시) 또는 도서 코드 일부
        const pager = paginate(activeBooks().filter(function (b) {
            return !keyword || b.title.toLowerCase().indexOf(lower) >= 0 || b.author.toLowerCase().indexOf(lower) >= 0 || b.bookId.indexOf(keyword) >= 0;
        }), p.get("page"));
        return heading("도서", '<a class="button button-primary" href="#/books/new">도서 등록</a>')
            + flashHtml() + errorHtml(state.error)
            + '<div class="toolbar">' + searchForm("/books", "도서 검색", "도서명, 저자, 도서 코드", keyword) + "</div>"
            + '<section class="panel"><div class="panel-header"><h2 class="panel-title">도서 목록</h2><span class="panel-count">' + pager.totalCount + '종</span></div><div class="table-wrap"><table class="data-table">'
            + '<thead><tr><th>도서 코드</th><th>도서명</th><th class="col-optional">저자</th><th class="col-optional">출판사</th><th>대출 가능</th><th>관리</th></tr></thead><tbody>'
            + (pager.items.length ? pager.items.map(function (b) {
                return '<tr><td><span class="code">' + esc(b.bookId) + '</span></td><td><span class="cell-main">' + esc(b.title) + "</span></td>"
                    + '<td class="col-optional">' + esc(b.author) + '</td><td class="col-optional">' + esc(b.publisher || "-") + "</td>"
                    + '<td class="num">' + (b.availQty > 0 ? b.availQty + " / " + b.totalQty : '<span class="full">0 / ' + b.totalQty + "</span>") + "</td>"
                    + '<td><div class="cell-actions"><a class="button button-small button-secondary" href="#/books/edit?id=' + encodeURIComponent(b.bookId) + '">수정</a>'
                    + '<form data-action="book-delete"><input type="hidden" name="bookId" value="' + esc(b.bookId) + '"><button class="button button-small button-danger" type="submit" data-confirm="‘' + esc(b.title) + '’ 도서를 삭제할까요?">삭제</button></form></div></td></tr>';
            }).join("") : '<tr><td colspan="6" class="empty-state">' + (keyword ? "검색 결과가 없습니다." : "등록된 도서가 없습니다.") + "</td></tr>")
            + "</tbody></table></div>" + pagerHtml("/books", pager, { keyword: keyword }) + "</section>";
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

    // BookServlet.save + BookDAO.insert/update 와 같은 검증과 규칙
    function saveBook(data) {
        const editing = data.has("bookId");
        const book = { bookId: data.get("bookId"), title: (data.get("title") || "").trim(), author: (data.get("author") || "").trim(), publisher: (data.get("publisher") || "").trim() };
        const kdc = data.get("kdc"), quantity = (data.get("totalQty") || "").trim(), errors = {};
        if (!editing && !/^[0-9]{3}$/.test(kdc || "")) errors.kdc = "분류번호는 숫자 3자리로 입력하세요.";
        checkText(errors, "title", book.title, "도서명", 300, true);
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
            flash = { type: "success", html: "도서 정보를 수정했습니다." };
        } else {
            // 같은 분류의 최대 일련번호 + 1 (삭제한 도서 번호도 포함해서 재사용하지 않는다)
            const serial = db.books.filter(function (b) { return b.bookId.slice(0, 3) === kdc; })
                .reduce(function (max, b) { return Math.max(max, Number(b.bookId.slice(4))); }, 0) + 1;
            if (serial > 999) { errors.kdc = "이 분류의 도서 일련번호가 모두 사용되었습니다."; return render(back); }
            db.books.push({ bookId: kdc + "-" + pad(serial, 3), title: book.title, author: book.author, publisher: book.publisher || null,
                totalQty: book.totalQty, availQty: book.totalQty, useYn: "Y", regDate: today() });
            flash = { type: "success", html: "도서를 등록했습니다." };
        }
        save(db);
        go("/books");
    }
    function deleteBook(data) {
        const book = db.books.find(function (b) { return b.bookId === data.get("bookId") && b.useYn === "Y"; });
        if (!book || book.availQty !== book.totalQty) return render({ error: "도서가 없거나 대출 중인 도서라 삭제할 수 없습니다.", keepScroll: true });
        book.useYn = "N"; save(db);
        flash = { type: "success", html: "도서를 삭제했습니다." };
        render({ keepScroll: true });
    }

    // ---------- 학생 ----------
    function studentList(p, state) {
        const keyword = (p.get("keyword") || "").trim(), highlight = state.highlight;
        // StudentDAO.search: 이름(대소문자 무시) 또는 대출 번호 일부. 등록일 최신순, 같으면 STUDENT_ID 역순
        const pager = paginate(db.students.filter(function (s) {
            return s.useYn === "Y" && (!keyword || s.studentName.toLowerCase().indexOf(keyword.toLowerCase()) >= 0 || s.cardNo.indexOf(keyword) >= 0);
        }).sort(function (a, b) { return a.regDate === b.regDate ? b.studentId - a.studentId : (a.regDate < b.regDate ? 1 : -1); }).map(studentStatus), p.get("page"));
        return heading("학생", '<a class="button button-primary" href="#/students/new">학생 등록</a>')
            + flashHtml() + errorHtml(state.error)
            + '<div class="toolbar">' + searchForm("/students", "학생 검색", "대출 번호 또는 이름", keyword) + "</div>"
            + '<section class="panel"><div class="panel-header"><h2 class="panel-title">학생 목록</h2><span class="panel-count">' + pager.totalCount + '명</span></div><div class="table-wrap"><table class="data-table">'
            + '<thead><tr><th>대출 번호</th><th>이름</th><th class="col-optional">연락처</th><th>상태</th><th>대출</th><th>관리</th></tr></thead><tbody>'
            + (pager.items.length ? pager.items.map(function (s) {
                let status;
                if (s.penalized) status = '<span class="badge badge-danger">대출 정지</span><span class="loan-count">' + esc(s.penaltyEndDate) + "부터 가능</span>";
                else if (s.overdueCount > 0) status = '<span class="badge badge-warning">연체 ' + s.overdueCount + "권</span>";
                else status = '<span class="badge badge-success">이용 가능</span>';
                return "<tr" + (highlight === s.cardNo ? ' class="row-highlight"' : "") + '><td><span class="card-no">' + esc(s.cardNo) + "</span></td>"
                    + '<td><span class="cell-main">' + esc(s.studentName) + '</span></td><td class="col-optional num">' + esc(s.phone || "-") + "</td>"
                    + "<td>" + status + "</td>"
                    + '<td class="num"><span class="' + (s.loanCount >= MAX_LOAN_COUNT ? "full" : "") + '">' + s.loanCount + " / " + MAX_LOAN_COUNT + "</span></td>"
                    + '<td><div class="cell-actions"><a class="button button-small button-secondary" href="#/students/edit?id=' + s.studentId + '">수정</a>'
                    + '<form data-action="student-delete"><input type="hidden" name="studentId" value="' + s.studentId + '"><button class="button button-small button-danger" type="submit" data-confirm="' + esc(s.cardNo + " " + s.studentName) + ' 학생을 삭제할까요?">삭제</button></form></div></td></tr>';
            }).join("") : '<tr><td colspan="6" class="empty-state">' + (keyword ? "검색 결과가 없습니다." : "등록된 학생이 없습니다.") + "</td></tr>")
            + "</tbody></table></div>" + pagerHtml("/students", pager, { keyword: keyword }) + "</section>";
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
        return heading(editing ? "학생 수정" : "학생 등록")
            + errorHtml(state.error)
            + '<section class="panel"><div class="panel-content">'
            + '<form data-action="student-save" data-disable-submit novalidate>'
            + (editing ? '<input type="hidden" name="studentId" value="' + student.studentId + '">' : "")
            + '<div class="form-group"><label id="cardNo-label">대출 번호</label><div class="readonly-box" aria-labelledby="cardNo-label">'
            + (editing ? '<span class="card-no">' + esc(student.cardNo) + "</span>" : '<span class="text-muted">등록하면 자동으로 부여됩니다.</span>')
            + '</div><span class="field-note">등록연도-순번 형식이며 바꿀 수 없습니다.</span></div>'
            + '<div class="form-group' + invalid(e, "studentName") + '"><label for="studentName">이름 <span>*</span></label><input class="form-input" id="studentName" name="studentName" maxlength="30" autocomplete="off" data-validate="required" required aria-describedby="studentName-error"' + ariaInvalid(e, "studentName") + ' value="' + esc(student.studentName) + '"><span class="form-error" id="studentName-error">' + esc(field(e, "studentName")) + "</span></div>"
            + '<div class="form-group' + invalid(e, "phone") + '"><label for="phone">연락처</label><input class="form-input" id="phone" name="phone" type="tel" maxlength="13" inputmode="numeric" placeholder="010-0000-0000" autocomplete="off" data-validate="phone" aria-describedby="phone-error"' + ariaInvalid(e, "phone") + ' value="' + esc(student.phone) + '"><span class="form-error" id="phone-error">' + esc(field(e, "phone")) + "</span></div>"
            + '<div class="form-actions"><a class="button button-secondary" href="#/students">취소</a><button class="button button-primary" type="submit">' + (editing ? "저장" : "등록") + "</button></div>"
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
            flash = { type: "success", html: "학생 정보를 수정했습니다." };
            save(db);
            return go("/students");
        }
        if (Object.keys(errors).length) return render({ student: input, errors: errors, keepScroll: true });
        const id = ++db.seqStudent, no = cardNo(today().slice(0, 4), id);
        db.students.push({ studentId: id, cardNo: no, studentName: input.studentName, phone: input.phone || null, useYn: "Y", regDate: today(), penaltyEndDate: null });
        save(db);
        flash = { type: "success", html: '학생을 등록했습니다. 대출 번호 <strong class="card-no">' + esc(no) + "</strong>" };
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
        flash = { type: "success", html: "학생을 삭제했습니다." };
        render({ keepScroll: true });
    }

    // ---------- 대출 ----------
    function loanList(p, state) {
        const keyword = (p.get("keyword") || "").trim(), lower = keyword.toLowerCase();
        const status = ["ALL", "UNRETURNED", "OVERDUE", "RETURNED"].indexOf(p.get("status")) >= 0 ? p.get("status") : "ALL";
        const pager = paginate(loansSorted().filter(function (l) {
            if (status === "UNRETURNED" && l.returnYn !== "N") return false;
            if (status === "OVERDUE" && !l.overdue) return false;
            if (status === "RETURNED" && l.returnYn !== "Y") return false;
            return !keyword || l.studentName.toLowerCase().indexOf(lower) >= 0 || l.cardNo.indexOf(keyword) >= 0 || l.bookTitle.toLowerCase().indexOf(lower) >= 0;
        }), p.get("page"));
        // LoanDAO.findActiveStudents / findAvailableBooks 와 같은 순서
        const students = db.students.filter(function (s) { return s.useYn === "Y"; }).map(studentStatus).sort(function (a, b) { return a.studentId - b.studentId; });
        const books = db.books.filter(function (b) { return b.useYn === "Y" && b.availQty > 0; })
            .sort(function (a, b) { return a.title < b.title ? -1 : a.title > b.title ? 1 : (a.bookId < b.bookId ? -1 : 1); });
        const form = state.form || {};
        const studentOptions = students.map(function (s) {
            let st, label, note;
            if (s.penalized) { st = "penalized"; label = "대출 정지"; note = "대출 정지 중 · " + s.penaltyEndDate + "부터 가능"; }
            else if (s.overdueCount > 0) { st = "overdue"; label = "연체"; note = "연체 도서 " + s.overdueCount + "권 · 반납 후 대출 가능"; }
            else if (s.loanCount >= MAX_LOAN_COUNT) { st = "limit"; label = s.loanCount + "/" + MAX_LOAN_COUNT; note = "대출 한도(" + MAX_LOAN_COUNT + "권) 도달"; }
            else { st = "ok"; label = s.loanCount + "/" + MAX_LOAN_COUNT; note = "대출 가능 · " + s.loanCount + "/" + MAX_LOAN_COUNT + "권"; }
            return '<option value="' + s.studentId + '" data-state="' + st + '" data-note="' + esc(note) + '" data-search="' + esc((s.cardNo + " " + s.studentName).toLowerCase()) + '"'
                + (String(form.studentId) === String(s.studentId) ? " selected" : "") + ">" + esc(s.cardNo + " " + s.studentName + " (" + label + ")") + "</option>";
        }).join("");
        const bookOptions = books.map(function (b) {
            return '<option value="' + esc(b.bookId) + '" data-search="' + esc(b.bookId + " " + b.title.toLowerCase()) + '"' + (form.bookId === b.bookId ? " selected" : "") + ">" + esc(b.bookId + " " + b.title) + " (" + b.availQty + "권)</option>";
        }).join("");
        const tabs = [["ALL", "전체"], ["UNRETURNED", "대출 중"], ["OVERDUE", "연체"], ["RETURNED", "반납"]].map(function (t) {
            return '<button class="tab' + (status === t[0] ? " active" : "") + '" type="submit" name="status" value="' + t[0] + '" aria-pressed="' + (status === t[0]) + '">' + t[1] + "</button>";
        }).join("");
        return heading("대출")
            + flashHtml() + errorHtml(state.error)
            + '<section class="panel" id="borrow"><div class="panel-header"><h2 class="panel-title">대출 등록</h2><span class="panel-count">1인 최대 ' + MAX_LOAN_COUNT + '권</span></div><div class="panel-content">'
            + '<form data-action="borrow" data-disable-submit novalidate><div class="form-grid">'
            + '<div class="form-group"><label for="studentId">학생 <span>*</span></label><div class="field-stack">'
            + '<label class="sr-only" for="studentFilter">학생 찾기</label><input class="form-input" id="studentFilter" type="search" placeholder="대출 번호 또는 이름" autocomplete="off" data-filter-for="studentId" aria-describedby="studentFilter-count">'
            + '<select class="form-select" id="studentId" name="studentId" data-validate="required" required aria-describedby="studentId-hint studentId-error"><option value="">선택</option>' + studentOptions + "</select>"
            + '<span class="field-note" id="studentFilter-count" aria-live="polite"></span></div>'
            + '<span class="field-hint" id="studentId-hint" aria-live="polite"></span><span class="form-error" id="studentId-error"></span></div>'
            + '<div class="form-group"><label for="bookId">도서 <span>*</span></label><div class="field-stack">'
            + '<label class="sr-only" for="bookFilter">도서 찾기</label><input class="form-input" id="bookFilter" type="search" placeholder="도서명 또는 도서 코드" autocomplete="off" data-filter-for="bookId" aria-describedby="bookFilter-count">'
            + '<select class="form-select" id="bookId" name="bookId" data-validate="required" required aria-describedby="bookId-error"><option value="">선택</option>' + bookOptions + "</select>"
            + '<span class="field-note" id="bookFilter-count" aria-live="polite"></span></div><span class="form-error" id="bookId-error"></span></div>'
            + '<div class="form-group"><label for="dueDate">반납 예정일 <span>*</span></label><input class="form-input" type="date" id="dueDate" name="dueDate" data-validate="required" required aria-describedby="dueDate-error" value="' + esc(form.dueDate || "") + '">'
            + '<div class="chips" role="group" aria-label="반납 예정일"><button class="chip" type="button" data-due-days="7">1주</button><button class="chip" type="button" data-due-days="14">2주</button><button class="chip" type="button" data-due-days="21">3주</button></div>'
            + '<span class="form-error" id="dueDate-error"></span></div>'
            + '</div><div class="form-actions"><button class="button button-primary" type="submit">대출 등록</button></div></form></div></section>'
            + '<div class="toolbar"><form class="tabs" data-route="/loans" role="group" aria-label="대출 상태">' + (keyword ? '<input type="hidden" name="keyword" value="' + esc(keyword) + '">' : "") + tabs + "</form>"
            + searchForm("/loans", "대출 검색", "도서명, 이름, 대출 번호", keyword, '<input type="hidden" name="status" value="' + status + '">') + "</div>"
            + '<section class="panel"><div class="panel-header"><h2 class="panel-title">대출 기록</h2><span class="panel-count">' + pager.totalCount + '건</span></div><div class="table-wrap"><table class="data-table">'
            + '<thead><tr><th>도서</th><th>대출 번호</th><th>이름</th><th class="col-optional">대출일</th><th>반납 예정일</th><th>상태</th><th></th></tr></thead><tbody>'
            + (pager.items.length ? pager.items.map(function (l) {
                return "<tr" + (l.overdue ? ' class="row-overdue"' : "") + ">" + loanCells(l)
                    + '<td class="num">' + esc(l.dueDate) + (l.returnYn === "Y" ? '<span class="cell-sub">반납 ' + esc(l.returnDate) + "</span>" : "") + "</td>"
                    + "<td>" + loanBadge(l) + "</td><td>"
                    + (l.returnYn === "Y" ? "" : '<form data-action="return"><input type="hidden" name="loanId" value="' + l.loanId + '"><button class="button button-small button-secondary" type="submit" data-confirm="‘' + esc(l.bookTitle) + "’ (" + esc(l.cardNo + " " + l.studentName) + ') 반납할까요?">반납</button></form>')
                    + "</td></tr>";
            }).join("") : '<tr><td colspan="7" class="empty-state">' + (keyword || status !== "ALL" ? "조건에 맞는 대출 기록이 없습니다." : "대출 기록이 없습니다.") + "</td></tr>")
            + "</tbody></table></div>" + pagerHtml("/loans", pager, { keyword: keyword, status: status }) + "</section>";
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
        flash = { type: "success", html: "대출을 등록했습니다." };
        go("/loans");
    }

    // LoanDAO.returnLoan: 반납 → 재고 +1 → 연체일수만큼 대출 정지 누적
    function returnLoan(data) {
        const loan = db.loans.find(function (l) { return l.loanId === Number(data.get("loanId")); });
        if (!loan) return render({ error: "해당 대출 기록을 찾을 수 없습니다.", keepScroll: true });
        if (loan.returnYn === "Y") { flash = { type: "info", html: "이미 반납된 대출입니다." }; return render({ keepScroll: true }); }
        const t = today();
        loan.returnYn = "Y"; loan.returnDate = t;
        db.books.find(function (b) { return b.bookId === loan.bookId; }).availQty += 1;
        const days = Math.max(0, diffDays(t, loan.dueDate));
        if (days > 0) {
            const student = db.students.find(function (s) { return s.studentId === loan.studentId; });
            student.penaltyEndDate = addDays(maxDate(student.penaltyEndDate || t, t), days);
            flash = { type: "info", html: "반납했습니다. " + days + "일 연체로 대출 정지 " + days + "일이 추가됐습니다." };
        } else {
            flash = { type: "success", html: "반납했습니다." };
        }
        save(db);
        render({ keepScroll: true });
    }

    function checkText(errors, name, input, label, max, required) {
        if (required && input === "") errors[name] = josa(label, "을", "를") + " 입력하세요.";
        else if (length(input) > max) errors[name] = josa(label, "은", "는") + " " + max + "자 이하로 입력하세요.";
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
