document.addEventListener("DOMContentLoaded", function () {
    setupMessages();
    setupDueDate();
    setupConfirmButtons();
    setupFormValidation();
    setupPhoneFormat();
    setupSelectFilters();
    setupStudentHint();
});

function getToday() {
    return toDateValue(new Date());
}

// 로컬 시간 기준 yyyy-MM-dd
function toDateValue(date) {
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

// 안내 배너에 닫기 버튼을 달고, 새로고침해도 같은 배너가 다시 뜨지 않게 주소의 msg 관련 파라미터를 지운다.
function setupMessages() {
    document.querySelectorAll(".message[data-dismissible]").forEach(function (message) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "message-close";
        button.setAttribute("aria-label", "안내 닫기");
        button.textContent = "×";
        button.addEventListener("click", function () {
            message.classList.add("hiding");
            setTimeout(function () { message.remove(); }, 250);
        });
        message.appendChild(button);
    });
    if (window.history && window.history.replaceState && window.URLSearchParams) {
        const url = new URL(window.location.href);
        let changed = false;
        ["msg", "days", "cardNo"].forEach(function (name) {
            if (url.searchParams.has(name)) { url.searchParams.delete(name); changed = true; }
        });
        if (changed) window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
}

// 반납 예정일: 오늘 이전은 고를 수 없고, 비어 있으면 2주 뒤로 채운다. [data-due-days] 버튼으로 빠르게 고른다.
function setupDueDate() {
    document.querySelectorAll('input[name="dueDate"]').forEach(function (field) {
        field.min = getToday();
        const chips = document.querySelectorAll("[data-due-days]");
        function plusDays(days) {
            const date = new Date();
            date.setDate(date.getDate() + days);
            return toDateValue(date);
        }
        function markActive() {
            chips.forEach(function (chip) {
                chip.classList.toggle("active", field.value === plusDays(Number(chip.dataset.dueDays)));
            });
        }
        if (!field.value) field.value = plusDays(14);
        chips.forEach(function (chip) {
            chip.addEventListener("click", function () {
                field.value = plusDays(Number(chip.dataset.dueDays));
                field.dispatchEvent(new Event("change"));
            });
        });
        field.addEventListener("change", markActive);
        markActive();
    });
}

function setupConfirmButtons() {
    document.querySelectorAll("[data-confirm]").forEach(function (element) {
        element.addEventListener("click", function (event) {
            if (!confirm(element.dataset.confirm)) event.preventDefault();
        });
    });
}

function setupFormValidation() {
    document.querySelectorAll("form[data-disable-submit]").forEach(function (form) {
        form.addEventListener("submit", function (event) {
            if (!validateForm(form)) { event.preventDefault(); return; }
            form.querySelectorAll('button[type="submit"],input[type="submit"]').forEach(function (button) { button.disabled = true; });
        });
        form.querySelectorAll("[data-validate]").forEach(function (field) {
            field.addEventListener("input", function () { validateField(field); });
            field.addEventListener("change", function () { validateField(field); });
        });
    });
}

function validateForm(form) {
    let valid = true, firstInvalid = null;
    form.querySelectorAll("[data-validate]").forEach(function (field) {
        if (!validateField(field)) { valid = false; if (!firstInvalid) firstInvalid = field; }
    });
    if (firstInvalid) firstInvalid.focus();
    return valid;
}

function validateField(field) {
    const type = field.dataset.validate, value = field.value.trim();
    let message = "";
    if (type === "required" && value === "") message = "필수 입력 항목입니다.";
    else if (type === "quantity") {
        const n = Number(value);
        if (value === "" || !Number.isInteger(n) || n < 1 || n > 999) message = "수량은 1~999 사이의 정수로 입력해 주세요.";
    } else if (type === "kdc" && !/^\d{3}$/.test(value)) message = "분류번호는 숫자 3자리로 입력해 주세요.";
    else if (type === "phone" && value !== "") {
        if (!/^01[016789]-\d{3,4}-\d{4}$/.test(value)) message = "연락처를 010-1234-5678 형식으로 입력해 주세요.";
    }
    if (!message && field.name === "dueDate" && value !== "" && value < getToday()) message = "반납 예정일은 오늘 이후여야 합니다.";
    const group = field.closest(".form-group"), error = document.getElementById(field.id + "-error");
    if (message) { field.setAttribute("aria-invalid", "true"); if (group) group.classList.add("invalid"); if (error) error.textContent = message; }
    else { field.removeAttribute("aria-invalid"); if (group) group.classList.remove("invalid"); if (error) error.textContent = ""; }
    return message === "";
}

// 숫자만 입력해도 010-1234-5678 형식으로 하이픈을 넣는다.
function setupPhoneFormat() {
    document.querySelectorAll('[data-validate="phone"]').forEach(function (field) {
        field.addEventListener("input", function () {
            const digits = field.value.replace(/\D/g, "").slice(0, 11);
            if (!/^01/.test(digits) || field.value.replace(/[\d-]/g, "") !== "") return;
            let formatted = digits;
            if (digits.length > 7) formatted = digits.slice(0, 3) + "-" + digits.slice(3, digits.length - 4) + "-" + digits.slice(-4);
            else if (digits.length > 3) formatted = digits.slice(0, 3) + "-" + digits.slice(3);
            if (formatted !== field.value) {
                field.value = formatted;
                validateField(field); // 검증 리스너가 포맷 전 값으로 먼저 돌았으므로 다시 검사한다.
            }
        });
    });
}

// 대출 등록: 검색 칸(data-filter-for="select id")에 입력하면 해당 select의 목록을 좁힌다.
// 하나만 남으면 바로 고른다. option의 data-search에 검색 대상 문자열을 넣어 둔다.
function setupSelectFilters() {
    document.querySelectorAll("[data-filter-for]").forEach(function (filter) {
        const select = document.getElementById(filter.dataset.filterFor);
        const counter = document.getElementById(filter.id + "-count");
        if (!select) return;
        filter.addEventListener("input", function () {
            const keyword = filter.value.trim().toLowerCase();
            const matches = [];
            Array.prototype.forEach.call(select.options, function (option) {
                if (!option.value) return;
                const hit = keyword === "" || (option.dataset.search || option.text.toLowerCase()).indexOf(keyword) >= 0;
                option.hidden = !hit;
                option.disabled = !hit;
                if (hit) matches.push(option);
            });
            if (keyword !== "" && matches.length === 1) {
                select.value = matches[0].value;
                select.dispatchEvent(new Event("change"));
            } else if (select.selectedOptions.length && select.selectedOptions[0].hidden) {
                select.value = "";
                select.dispatchEvent(new Event("change"));
            }
            if (counter) counter.textContent = keyword === "" ? "" : (matches.length ? matches.length + "건 일치" : "일치하는 항목이 없습니다");
        });
        filter.addEventListener("keydown", function (event) {
            if (event.key === "Enter") { event.preventDefault(); select.focus(); }
        });
    });
}

// 고른 학생이 지금 빌릴 수 있는지 select 아래에 보여 준다. 최종 판단은 서버가 다시 한다 (contract §8-2).
function setupStudentHint() {
    const select = document.getElementById("studentId");
    const hint = document.getElementById("studentId-hint");
    if (!select || !hint) return;
    function show() {
        const option = select.options[select.selectedIndex];
        const state = option ? option.dataset.state : "";
        hint.className = "field-hint" + (state === "ok" ? " hint-ok" : state === "limit" ? " hint-warn" : state ? " hint-danger" : "");
        hint.textContent = state ? option.dataset.note : "";
    }
    select.addEventListener("change", show);
    show();
}
