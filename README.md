<p align="center"><img src="web/img/app-icon.png" width="120" alt="Book On 아이콘"></p>

# Book On

학교 도서실의 도서·학생·대출·반납을 한 화면에서 관리하는 웹 애플리케이션. 응용프로그래밍 개발 2학기 팀 프로젝트.

- 소개: **https://bookon-gamma.vercel.app/**
- 도서관(공개): **https://bookon-gamma.vercel.app/library/**: 현황, 분야별 둘러보기, 도서 찾기 (읽기 전용)
- 관리자: **https://bookon-gamma.vercel.app/admin/**: 로그인 후 도서·학생·대출 관리

## 주요 기능

- **도서**: 등록·수정·검색·삭제. 도서 코드는 한국십진분류(KDC) 3자리 + 같은 분류 안의 일련번호(`813-001`)로 자동으로 붙는다. 보유 권수와 대출 가능 권수를 따로 관리하고, 삭제는 이력을 남기는 방식(`USE_YN = 'N'`)이다.
- **학생**: 등록·수정·검색·삭제. 등록하면 대출 번호(등록연도-순번, `2026-0031`)가 자동으로 붙는다. 같은 이름이어도 대출 번호로 구분한다.
- **대출·반납**: 1인 최대 3권. 빌려 주기 전에 이용 중지 → 대출 정지 → 연체 → 한도 → 재고 순서로 확인하고, 걸리면 이유를 보여 준다. 반납 예정일은 1주·2주·3주 버튼으로 고른다.
- **연체와 대출 정지**: 늦게 반납하면 늦은 날수만큼 대출 정지. 이미 정지 중이면 끝나는 날에서 이어 붙인다.
- **현황**: 보유·대출 가능·대출 중·연체 권수, 최근 대출, 상태별(전체·대출 중·연체·반납) 대출 기록.
- **목록**: 15건씩 페이지 나누기, 도서명·저자·도서 코드·대출 번호 검색.

## 두 가지 버전

| | 과제 버전 | 온라인 버전 |
|---|---|---|
| 기술 | JSP/Servlet, JDBC, Oracle 11g XE | Vercel 함수(Node), Postgres(Neon) |
| 실행 | 각자의 PC에서 Tomcat 10.1 | https://bookon-gamma.vercel.app |
| 코드 | `src/main/java`, `src/main/webapp`, `sql/` | `web/`, `api/` |
| 규칙 | [docs/contract.md](docs/contract.md) | 과제 버전과 같은 규칙과 문구를 Postgres로 옮김 |
| 더 있는 것 | | 관리자 로그인, 공개 도서관 화면, 분야별 둘러보기·분야 필터, 추가 샘플(학생 100명·도서 100종), 새 디자인 |

온라인 버전의 구조와 설정은 [web/README.md](web/README.md)에 있다.

## 팀

| 이름 | 역할 | GitHub |
|---|---|---|
| 이남진 | 팀장·통합 (계약 문서, 통합, 발표) | [namjin22](https://github.com/namjin22) |
| 양은준 | DB (테이블, 샘플 데이터, SQL 점검) | [yangeunjun00](https://github.com/yangeunjun00) |
| 임규범 | 화면 (JSP, CSS, JavaScript) | [Beom09](https://github.com/Beom09) |
| 박시온 | Java·Servlet (모델, DAO, 서블릿) | [sxonz](https://github.com/sxonz) |

## 데이터 구조

![ERD](docs/erd.png)

학생(`TBL_STUDENT`)과 도서(`TBL_BOOK`)를 대출(`TBL_LOAN`)이 잇는다. 대출·반납은 한 트랜잭션에서 학생 행을 먼저 잠그고 재고를 조건부로 바꿔, 동시에 눌러도 한도와 재고를 넘지 않는다.

## 과제 버전 실행

환경: **JDK 21 + Apache Tomcat 10.1 + Eclipse (Dynamic Web Project) + Oracle 11g XE**. 서블릿은 `jakarta.servlet`, JSTL은 Jakarta JSTL(`jakarta.tags.core`)을 쓴다.

1. Oracle 11g XE를 설치하고 서비스 `OracleServiceXE`와 리스너를 켠다.
2. `sql/` 스크립트를 순서대로 실행한다: `00_create_user.sql`(system 계정) → `01_create_tables.sql` → `02_sample_data.sql`
   - 한글이 깨지지 않게 cmd에서 `set NLS_LANG=KOREAN_KOREA.AL32UTF8`을 먼저 입력하고 `sqlplus`로 `bookon` 계정에 접속한다.
   - `02`는 데이터를 지우고 오늘 날짜 기준으로 다시 넣는다. 결과: 도서 18, 학생 8, 대출 11(미반납 7, 연체 2).
   - 선택: `04_more_sample_data.sql`(도서 132, 학생 30으로 늘려 페이지 나누기 확인), 그다음 `05_team_students.sql`(팀원 4명).
   - `03_loan_return.sql`은 실행용이 아니라 `LoanDAO`의 대출·반납 SQL을 설명하는 문서다.
3. `src/main/java/db.properties.example`을 같은 폴더에 `db.properties`로 복사하고 접속 정보를 넣는다. (`.gitignore`에 들어 있어 커밋되지 않는다.)
4. Eclipse에서 프로젝트를 가져온다 (File → Import → Existing Projects into Workspace). `.project`, `.classpath`, `.settings`와 `WEB-INF/lib`의 jar(ojdbc6, Jakarta JSTL)가 들어 있다.
5. Tomcat v10.1 서버에 올려 실행하고 `http://localhost:8080/bookon/`을 연다. Oracle XE가 8080을 쓰고 있으면 Tomcat 포트를 8081로 바꾼다.

DB 접속 주소: `jdbc:oracle:thin:@localhost:1521:XE`

## 폴더 구조

```
sql/                  DB 스크립트 (테이블, 샘플 데이터, 대출·반납 SQL 설명)
src/main/java/        Java: model, dao, servlet, filter, util
src/main/webapp/      JSP, CSS, JavaScript, 이미지, WEB-INF/lib
docs/                 계약(contract.md), ERD, HITL 기록(hitl/)
web/                  온라인 버전 화면·서버 코드·테스트 (CSS·JS·이미지 일부는 src/main/webapp 원본을 빌드 때 복사)
api/                  Vercel 함수 입구
package.json          온라인 버전 Node 의존성 (pg, 글꼴 pretendard)
vercel.json           Vercel 빌드·배포 설정
```

## 문서

- [docs/contract.md](docs/contract.md): URL, 파라미터, 필드 이름, DB 규칙. 두 버전 모두 이 문서를 따른다.
- [docs/hitl/](docs/hitl/): AI가 만든 코드와 데이터를 사람이 실행해 확인한 기록, AI 자동 점검 기록.
- 샘플 도서의 KDC 분류번호와 출판사 일부는 AI가 붙인 값이라 실제 판본과 다를 수 있다 ([docs/hitl/db.md](docs/hitl/db.md)).
