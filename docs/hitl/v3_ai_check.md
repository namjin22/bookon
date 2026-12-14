# v3 AI 자동 점검 기록 (대출 번호 + UI/UX 개선)

> **이 문서는 사람의 검증 기록이 아니다.** Claude Code(AI)가 코드를 바꾸고 스스로 실행한 점검 결과다.
> 팀원이 직접 실행해 확인한 내용은 각자 HITL 파일에 따로 적는다. 사람이 확인한 범위는 맨 아래 "사람 확인 범위"에 정리했다.

- 날짜: 2026-12-14
- 실행 PC: 팀장 PC (Oracle·Docker 없음)

## 바꾼 내용

| 영역 | 파일 | 내용 |
|---|---|---|
| DB | `sql/01_create_tables.sql`, `02_sample_data.sql`, `03_loan_return.sql` | `STUDENT_NO` → `CARD_NO`(등록연도-순번), UNIQUE·CHECK 제약, 샘플 데이터 |
| Java | `Student`, `Loan`, `StudentDAO`, `LoanDAO`, `StudentServlet`, `LoanServlet` | 대출 번호 자동 부여, 학번 입력·검증 제거, 대출 번호 검색, `Loan.overdueDays` |
| 화면 | `main.jsp`, `student/*.jsp`, `loan/list.jsp`, `book/list.jsp`, `header.jspf`, `css/style.css`, `js/app.js` | 대출 번호 + 이름 표시, 상태 탭, 학생 찾기·상태 미리 안내, 반납 예정일 빠른 선택, 연락처 자동 하이픈 등 |
| 문서 | `docs/contract.md` §9, `docs/erd.png`(+`erd-source.html`), README | v3 규칙과 ERD |

## AI가 실행한 점검

| 무엇을 | 어떻게 | 결과 |
|---|---|---|
| Java 컴파일 | `javac --release 21` + jakarta.servlet-api 6.0 | 성공 (기존 serial 경고 4개만) |
| JSP 렌더링 | 임시 Tomcat 10.1.63에 배포, 가짜 데이터를 넣는 미리보기 서블릿(레포에 넣지 않음)으로 모든 화면 요청 | 14개 URL 모두 200 |
| DB 없을 때 | 실제 서블릿(`/student/list`, `/loan/list`, `/main` 등)을 db.properties 없이 요청 | 오류 배너가 뜨고 화면은 정상 |
| 화면 모양 | 헤드리스 Chrome 캡처 (데스크톱 1280, 모바일 600) | `view/v3-ai-*.png` |
| JS 동작 | 헤드리스 Chrome에서 입력 이벤트를 흉내 냄 | 아래 표 |

| JS 점검 | 결과 |
|---|---|
| 학생 찾기에 `0006` 입력 | 1명 찾음, 자동 선택, "최대 대출 권수(3권)…" 주황 안내 |
| `김민준` 입력 (같은 이름 2명) | 2명 찾음, 자동 선택 안 함 → 대출 번호로 고르게 함 |
| 대출 정지 학생 선택 | "대출 정지 중입니다. (날짜)부터 대출할 수 있습니다." 빨간 안내 |
| 반납 예정일 `1주` 버튼 | 오늘 + 7일, 버튼 강조 |
| 연락처 `01012345678` 입력 | `010-1234-5678`로 바뀌고 오류 문구 없음 |

## AI가 낸 오류와 수정

| AI가 낸 오류 | 어떻게 발견했나 | 어떻게 고쳤나 |
|---|---|---|
| 상태 탭 링크(`c:url`)에 첫 방문 시 `;jsessionid=...`가 붙음 | 렌더링된 HTML 확인 | 탭을 GET 폼 버튼으로 바꿈 |
| 모바일에서 대출 등록 칸이 화면 밖으로 넓어짐 | 모바일 캡처 | 그리드 열을 `minmax(0,1fr)`로 |
| 모바일에서 탭과 검색창 사이에 큰 빈칸 | 모바일 캡처 | 검색 폼 `flex:none` |
| 연락처 하이픈이 붙은 뒤에도 오류 문구가 남음 | JS 점검 | 포맷한 뒤 다시 검증 |

## 사람 확인 범위

이 PC에는 Oracle이 없어 SQL과 실제 DB 연동은 AI가 실행하지 않았다.

| 항목 | 상태 |
|---|---|
| `01` → `02` 실행: 도서 18, 학생 8, 대출 11(미반납 7, 연체 2), AVAIL_QTY 검증 0행, `CARD_NO` = 등록연도-순번 0행, `SEQ_STUDENT` 9 | 양은준 PC에서 실행해 확인 (`db_check_result_v3_2026-12-14.txt`) |
| `04` 실행: 도서 132, 학생 30, 대출 11, `CARD_NO` 불일치 0행, `SEQ_STUDENT` 31 | 양은준 PC에서 실행해 확인 (`db_check_result_v3_04_2026-12-14.txt`) |
| v3 화면을 Oracle과 연결해 확인 (학생 등록·검색, 대출·반납, 같은 이름 구분) | 하지 않기로 했다. 같은 규칙은 온라인 버전 자동 테스트(`web/test`, AI 실행)로만 확인했다 |
