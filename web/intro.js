// 소개 페이지: 온라인 버전 DB의 현황 숫자를 채운다. 서버에 연결할 수 없으면 그 칸을 숨긴 채로 둔다.
(function () {
    "use strict";
    document.addEventListener("DOMContentLoaded", function () {
        const section = document.querySelector(".live");
        if (!section || !window.fetch) return;
        fetch("/api/summary", { headers: { Accept: "application/json" } })
            .then(function (res) { if (!res.ok) throw new Error(String(res.status)); return res.json(); })
            .then(function (s) {
                section.querySelectorAll("[data-live]").forEach(function (el) {
                    el.textContent = Number(s[el.dataset.live] || 0).toLocaleString("ko-KR");
                });
                const alert = section.querySelector("[data-live-alert]");
                if (alert && s.overdue > 0) alert.classList.add("alert");
                section.hidden = false;
            })
            .catch(function () { /* 숫자 없이도 소개는 읽을 수 있다 */ });
    });
})();
