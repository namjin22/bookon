# Book On

응용프로그래밍 개발 2학기 팀 프로젝트. 학교 도서실의 도서·학생·대출·반납을 관리하는 웹 애플리케이션.

- 스택: Eclipse Dynamic Web Project, Tomcat, Java, JSP/Servlet, JDBC, Oracle 11g XE, HTML/CSS/JS
- 개발·시연 환경(전원 동일하게 맞춘다): **JDK 21 + Apache Tomcat 10.1 + Eclipse (Dynamic Web Project, Tomcat v10.1 런타임)**
  - 서블릿은 `jakarta.servlet`, JSP의 JSTL은 Jakarta JSTL(`jakarta.tags.core`)을 쓴다. (`javax.servlet`은 쓰지 않는다)
- 계약(URL·파라미터·필드명·규칙)은 [docs/contract.md](docs/contract.md)가 기준이다.

## 팀과 담당 폴더

| 역할 | GitHub | 담당 폴더 |
|---|---|---|
| 팀장·통합 | namjin22 | `docs/`, `README.md`, 최종 통합·발표 |
| DB (1번) | yangeunjun00 | `sql/` |
| 화면 (2번) | Beom09 | `src/main/webapp/` (JSP, css, js) |
| Java·Servlet (3번) | sxonz | `src/main/java/` |

**자기 폴더만 수정한다.** 남의 폴더를 고쳐야 하면 단톡에 먼저 말한다.

## 작업 규칙 (팀장 승인 없이 바로 push 해도 된다)

1. 작업 시작 전: `git pull --rebase`
2. 내 폴더의 파일만 고친다.
3. 작게 자주 커밋하고 `main`에 바로 push 한다. 커밋 메시지는 `[db]`, `[view]`, `[java]`, `[docs]`로 시작한다. 예: `[view] 도서 목록 JSP 변환`
4. push가 거부되면 `git pull --rebase` 후 다시 push 한다.
5. **컬럼명, 값(Y/N), URL, 파라미터 이름을 바꿀 때는 먼저 단톡에 알리고 `docs/contract.md`를 같이 고친다.** 한 곳만 바뀌면 통합 때 깨진다.
6. `db.properties`와 비밀번호는 커밋하지 않는다. (`.gitignore`에 들어 있다)
7. AI가 만든 코드는 직접 실행해서 확인한 뒤 커밋하고, 확인 기록은 `docs/hitl/`에 남긴다.
8. 깨진 상태로 push 하지 않는다. 자기 화면·기능이 실행되는지 확인하고 올린다.

## 로컬 환경 세팅 (실행·시연 순서)

1. Oracle 11g XE를 설치한다. 각자 자기 PC의 DB를 쓴다. (서비스 `OracleServiceXE`와 리스너가 실행 중이어야 한다.)
2. `sql/`의 스크립트를 순서대로 실행한다: `00_create_user.sql`(system 계정) → `01_create_tables.sql` → `02_sample_data.sql`
   - `02_sample_data.sql`은 UTF-8 파일이다. cmd에서 `sqlplus`를 켜기 전에 같은 창에서 `set NLS_LANG=KOREAN_KOREA.AL32UTF8`을 먼저 입력한 뒤 `bookon`으로 접속해 `@sql/02_sample_data.sql`을 실행해야 한글이 깨지지 않는다.
   - v3(대출 번호)부터 `TBL_STUDENT`의 학번 컬럼이 대출 번호(`CARD_NO`)로 바뀌었다. 예전 DB를 쓰던 PC는 `01`부터 다시 실행한다.
   - `02`는 데이터를 지우고 다시 넣으므로 `01` 없이 다시 실행해도 된다. 날짜가 오늘 기준으로 들어가므로 **시연 직전에 다시 실행**한다. 끝나면 도서 18, 학생 8, 대출 11(미반납 7, 연체 2)이어야 한다.
   - 목록 화면의 페이지 나누기(15건씩)를 보려면 `02` 다음에 `04_more_sample_data.sql`을 실행한다 (선택). 도서 114종, 학생 22명이 더해져 도서 132, 학생 30이 되고, 대출 11건은 그대로다. 추가 도서의 KDC 번호·출판사는 AI가 붙인 값이라 실제 판본과 다를 수 있다.
   - 팀원 4명(이남진, 양은준, 임규범, 박시온)을 학생으로 넣으려면 `04` 다음에 `05_team_students.sql`을 실행한다 (선택, 연락처 없음). 학생이 34명이 되고, 화면에서 새로 등록하면 그다음 대출 번호를 받는다.
   - `03_loan_return.sql`은 실행용이 아니라 `LoanDAO`가 쓰는 대출·반납 SQL을 설명하는 문서다.
3. `src/main/java/db.properties.example`을 같은 폴더에 `db.properties`로 복사하고 `db.url`, `db.user`, `db.password`, `db.driver` 값을 넣는다. (커밋하지 않는다. 비밀번호는 README·발표자료·캡처에 쓰지 않는다.)
4. Eclipse에서 이 레포를 가져온다. (File → Import → Git → Projects from Git, 이미 클론했다면 Existing Projects into Workspace) 프로젝트 설정(`.project`, `.classpath`, `.settings`)과 `WEB-INF/lib`의 jar(ojdbc6, Jakarta JSTL)는 레포에 들어 있다.
5. Servers 탭에서 Tomcat v10.1 서버를 만들고 프로젝트를 올린 뒤 Run on Server로 실행한다. Oracle XE가 8080 포트를 쓰는 PC에서는 Tomcat HTTP 포트를 8081로 바꾼다.
6. 브라우저에서 `http://localhost:8081/bookon/`(포트가 8080이면 8080)을 연다. `index.jsp`가 `/main`(대시보드)으로 이동한다.

DB 접속 주소: `jdbc:oracle:thin:@localhost:1521:XE`

## 폴더 구조

```
sql/                  DB 스크립트 (1번)
src/main/java/        Java: model, dao, servlet, filter, util (3번)
src/main/webapp/      JSP, css, js, WEB-INF/lib (2번)
docs/                 계약, HITL 기록, 발표·제출 자료 (팀장)
web/                  온라인 버전 화면과 서버 코드 (Vercel + Postgres, 화면 CSS·JS·이미지는 src/main/webapp 원본을 빌드 때 복사)
api/                  Vercel 함수 입구 (web/server 를 부른다)
package.json          온라인 버전 Node 의존성 (pg, 글꼴 pretendard)
vercel.json           Vercel 빌드·배포 설정
```

## 온라인 버전 (Vercel)

- 프로젝트 소개: **https://bookon-gamma.vercel.app/**
- 도서관(공개): **https://bookon-gamma.vercel.app/library/** — 현황과 도서 찾기 (읽기 전용)
- 관리자: **https://bookon-gamma.vercel.app/admin/** — 로그인 후 도서·학생·대출 관리

Vercel은 Tomcat·Oracle을 실행할 수 없어서, 같은 화면과 규칙을 Vercel 함수(Node)와 Postgres(Neon)로 옮긴 온라인 버전을 따로 올린다. 입력한 데이터는 서버 DB에 저장된다. 과제 제출물은 JSP·Servlet·Oracle 버전이다.
온라인 버전에만 있는 것: 관리자 로그인, 분야별 둘러보기·분야 필터, 새 디자인(글꼴·분야 색), 추가 샘플(학생 100명·도서 100종).

시연 전에 할 일:
- 관리자 화면 맨 아래 **샘플 데이터로 초기화**를 누른다. 샘플 날짜가 오늘 기준으로 다시 들어가 연체 일수가 맞고, 연습으로 입력한 내용도 정리된다.
- 시연 몇 분 전에 사이트를 한 번 연다. 무료 DB가 쉬고 있으면 첫 요청이 1~2초 늦다.
- 관리자 비밀번호는 발표 화면·캡처에 나오지 않게 한다. 바꾸려면 Vercel → Settings → Environment Variables에서 `ADMIN_PASSWORD`를 고치고 Redeploy 한다 (기존 로그인은 모두 끊긴다).

구조, 처음 설정(DB 연결, 관리자 비밀번호), 로컬 실행은 [web/README.md](web/README.md).
