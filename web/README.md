# Book On 온라인 버전 (Vercel + Postgres)

과제 제출물(JSP·Servlet·Oracle)은 Tomcat과 Oracle이 있어야 돌아가서 Vercel에 그대로 올릴 수 없다.
그래서 **같은 화면과 같은 규칙을 Vercel 함수(Node)와 Postgres로 옮긴 온라인 버전**을 따로 둔다. 입력한 데이터는 서버 DB에 저장되어 누가 어디서 열어도 같다.

- 주소: https://bookon-gamma.vercel.app/ (프로젝트 소개), `/library/` (도서관, 공개), `/admin/` (관리자)
- 과제 제출물은 여전히 `src/main`(JSP·Servlet·Oracle)이다. 이 폴더는 그 화면 파일(CSS·JS·이미지)을 빌드할 때 복사해서 쓴다.

## 화면

| 주소 | 누가 | 할 수 있는 일 |
|---|---|---|
| `/` | 누구나 | 프로젝트 소개: 하는 일, 대출 확인 순서, 두 버전(과제·온라인), ERD, 팀. 현황 숫자는 DB에서 바로 읽는다. |
| `/library/` | 누구나 | 첫 화면 검색창, 도서관 현황(보유·대출 가능·대출 중·연체 권수), 분야별(KDC 주류 0~9) 둘러보기, 새로 들어온 도서, 도서 검색(도서명·저자·도서 코드 + 분야). 읽기 전용이고 학생 이름·대출 번호 같은 개인정보는 보이지 않는다. |
| `/admin/` | 관리자 | 비밀번호로 로그인한 뒤 과제 버전과 같은 홈·도서·학생·대출 화면. 등록·수정·삭제·대출·반납, 샘플 데이터로 초기화. 도서·학생 목록의 **대출** 버튼을 누르면 그 도서(학생)가 미리 골라진 대출 등록 칸으로 간다. |

## 구조

| 파일 | 역할 |
|---|---|
| `index.html`, `intro.js` | 소개 페이지 (정적 HTML, 현황 숫자만 API로 채움) |
| `library/index.html`, `admin/index.html` | 도서관(공개) 화면, 관리자 화면 껍데기 (`<body data-mode>`로 구분) |
| `client.js` | 해시 라우팅(`#/books` …), API 호출, 화면 그리기. 마크업·문구는 JSP와 같다 |
| `web.css` | 온라인 버전 디자인. `style.css` 위에 덮어써서 온라인 버전만 바뀐다 (과제 버전 화면은 그대로). 분야별 책등 색, 현황 카드, 도서관 첫 화면, 소개 페이지 |
| `server/service.js` | 업무 규칙과 SQL. `BookDAO`·`StudentDAO`·`LoanDAO`와 각 Servlet의 검증을 Postgres로 옮겼다 |
| `server/app.js` | `/api/*` 라우팅, 관리자 로그인(세션 쿠키), 오류 응답 |
| `server/db.js` | Postgres 연결, 테이블 만들기(`sql/01`과 같은 제약), 샘플 데이터 넣기 |
| `server/sample-data.js` | 샘플: `sql/02` + `04` + `05`와 같은 내용에 온라인 버전 전용 학생 100명·도서 100종을 더했다 (도서 232, 학생 134, 대출 11). 추가분은 과제 버전 SQL에는 없다. |
| `server/rules.js` | 공통 규칙 값(최대 3권, 15건씩, 한국 날짜, 조사 처리) |
| `../api/index.js` | Vercel 함수 입구. 환경 변수를 읽어 `server/app.js`에 넘긴다 |
| `build.mjs` | `dist/`를 만든다. `css/style.css`, `js/app.js`, `img/`는 `src/main/webapp` 원본을, ERD는 `docs/erd.png`를, 앱 아이콘은 `web/img/`를, 글꼴은 `node_modules/pretendard`(SIL OFL 1.1)를 그대로 복사한다 |
| `dev-server.mjs` | 로컬 실행 (`npm run dev`) |
| `test/api.test.mjs` | API 전체 테스트 (`npm test`, 내장 Postgres로 돈다) |

### 규칙 (과제 버전과 같다, `docs/contract.md`)

- 대출 번호: 등록연도-순번(`STUDENT_ID` 4자리), 시퀀스로 자동 부여
- 대출 확인 순서: 이용 중지 → 대출 정지 → 연체 → 한도(3권) → 재고
- 연체 반납: 연체일수만큼 대출 정지 누적 (이미 정지 중이면 끝 날짜에서 이어 붙임)
- 도서 코드: KDC 3자리-일련번호, 삭제한 번호는 다시 쓰지 않음
- 삭제 제한: 대출 중인 도서, 미반납 대출이 있는 학생은 삭제하지 않음 (`USE_YN = 'N'`)
- 목록 15건씩, 페이지 번호 앞뒤 2개
- 날짜는 서버 위치와 관계없이 한국 시간 기준
- 온라인 버전에만 있는 것: 분야 필터(`/api/books?cls=8`)와 분야별 집계(`/api/categories`). 분야는 도서 코드 첫 자리(KDC 주류)다.

### 동시성과 보안

- 대출은 학생 행을 `FOR UPDATE`로 잠그고 재고를 `avail_qty > 0` 조건으로 줄여, 동시에 눌러도 한도·재고를 넘지 않는다. 도서 등록은 분류별 advisory lock으로 같은 코드가 두 번 나오지 않게 한다.
- 관리자 세션: 서명한 쿠키(`HttpOnly`, `Secure`, `SameSite=Strict`, 8시간). 비밀번호를 바꾸면 기존 세션은 모두 끊긴다.
- 로그인은 IP당 10분에 5번 틀리면 잠시 막는다.
- 변경 요청은 JSON만 받고 다른 출처(Origin)에서 온 요청은 거부한다.
- 학생·대출 API는 로그인한 관리자만 부를 수 있다.
- 화면은 모든 값을 이스케이프하고, `vercel.json`의 CSP가 인라인 스크립트와 외부 스크립트를 막는다.

## 처음 설정 (한 번만)

1. **DB 연결**: Vercel의 이 프로젝트 → **Storage** → **Create Database** → **Neon (Postgres)**.
   - 지역은 **Singapore (ap-southeast-1)** 로 고른다. 함수 지역(`vercel.json`의 `sin1`)과 같아야 빠르다.
   - 무료 요금제(Free)면 충분하다.
   - 프로젝트에 연결하면 `DATABASE_URL`이 환경 변수로 자동으로 들어간다.
2. **관리자 비밀번호**: 프로젝트 → **Settings → Environment Variables**.
   - `ADMIN_PASSWORD`에 비밀번호를 넣는다 (Production). 길고 추측하기 어렵게 정한다.
   - 이 비밀번호는 README나 캡처에 쓰지 않는다.
3. **다시 배포**: Deployments → 맨 위 배포 → Redeploy. (환경 변수는 다시 배포해야 적용된다.)

첫 요청 때 테이블을 만들고 샘플 데이터를 넣는다. 이후에는 입력한 데이터가 그대로 남는다. 단, `sample-data.js`의 `version`을 바꿔 배포하면 첫 요청에서 DB가 새 샘플로 한 번 다시 채워진다 (그때까지 입력한 내용은 지워진다). 관리자 화면 푸터의 **샘플 데이터로 초기화**는 모든 데이터를 지우고 오늘 날짜 기준 샘플로 되돌린다.

DB나 비밀번호가 없으면 화면에 무엇이 빠졌는지 안내가 나온다.

## 로컬에서 실행

Node 20 이상이 필요하다.

```
npm install
npm run dev      # http://localhost:8098/  도서관 /library/  관리자 /admin/ (로컬 비밀번호 bookon-local)
npm test         # API 테스트
```

- `DATABASE_URL`이 없으면 내장 Postgres(PGlite)를 `web/.pglite` 폴더에 만들어 쓴다. 이 폴더는 커밋하지 않는다.
- 지우고 다시 시작하려면 그 폴더를 지운다.
- 진짜 Postgres로 돌리려면 `DATABASE_URL`과 `ADMIN_PASSWORD`를 환경 변수로 주고 실행한다.

## 배포

`main`에 push 하면 Vercel이 자동으로 다시 배포한다.

레포 루트의 `vercel.json`이 정한다:
- 설치 `npm ci`
- 빌드 `node web/build.mjs`
- 출력 `web/dist`
- 함수 지역 `sin1`
- `/api/*` → `api/index.js`
- 보안 헤더

Vercel 프로젝트 설정의 Framework Preset은 Other, Root Directory는 비워 둔다.
