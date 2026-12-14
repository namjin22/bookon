# Book On 체험 데모 (Vercel)

실제 서비스(JSP·Servlet·Oracle)는 Tomcat과 Oracle이 있어야 돌아가므로 Vercel에 올릴 수 없다.
그래서 **같은 화면과 같은 규칙을 브라우저 안에서 흉내 내는 정적 데모**를 따로 만들어 Vercel에 올린다.
발표·포트폴리오에서 링크 하나로 써 보게 하는 용도다. 과제 제출물은 여전히 JSP·Servlet·Oracle 버전이다.

## 구조

| 파일 | 역할 |
|---|---|
| `index.html` | 껍데기 (헤더, `<main id="app">`, 데모 안내와 초기화 버튼이 있는 푸터) |
| `demo.js` | 해시 라우팅(`#/main`, `#/books`, `#/students`, `#/loans` …), 화면 그리기, 규칙, localStorage 저장 |
| `sample-data.js` | 샘플 데이터. `sql/02_sample_data.sql` + `sql/04_more_sample_data.sql`과 같은 내용 |
| `build.mjs` | `dist/`를 만든다. `css/style.css`, `js/app.js`, `img/`는 **`src/main/webapp`의 원본을 그대로 복사**한다 |
| `../vercel.json` | Vercel 빌드 명령·출력 폴더·보안 헤더 |

- 화면 마크업과 클래스는 JSP와 같다. 공통 동작(검증, 학생 찾기, 반납 예정일 버튼, 연락처 하이픈 등)은 `app.js`의 함수를 화면을 그릴 때마다 다시 호출해서 쓴다. 그래서 실제 앱의 CSS·JS를 고치면 데모도 다음 배포 때 같이 바뀐다.
- 데이터는 방문자 브라우저의 localStorage(`bookon-demo-v5`)에만 저장된다. 처음 열면 `sample-data.js`의 샘플(도서 132, 학생 34, 대출 11)을 오늘 날짜 기준으로 만든다. 푸터의 **샘플 데이터로 초기화**로 되돌린다.
- 규칙은 `docs/contract.md`를 따른다: 대출 번호(등록연도-순번) 자동 부여, 최대 3권, 대출 확인 순서(이용 중지 → 대출 정지 → 연체 → 한도 → 재고), 연체 반납 시 정지 누적, 도서 코드(KDC-일련번호), 삭제 제한, 목록 15건씩 페이지 나누기.
- 서버가 없으므로 동시성(학생 행 잠금 등)은 흉내 내지 않는다.

## 로컬에서 보기

```
node web-demo/build.mjs
```

그다음 `web-demo/dist/index.html`을 브라우저로 연다. (Node 18 이상)

## Vercel 배포

1. vercel.com에서 **Add New → Project**를 누르고 이 GitHub 레포를 Import 한다.
2. 설정은 그대로 둔다. 레포 루트의 `vercel.json`이 빌드 명령(`node web-demo/build.mjs`)과 출력 폴더(`web-demo/dist`)를 정한다. Framework Preset은 Other, Root Directory는 비워 둔다.
3. Deploy. 이후 `main`에 push 할 때마다 자동으로 다시 배포된다.

CLI로 할 때: `npm i -g vercel` → 레포 루트에서 `vercel` (미리보기) / `vercel --prod` (운영).

## 보안 헤더 (`vercel.json`)

`Content-Security-Policy: default-src 'self'` 등으로 외부 스크립트와 인라인 스크립트를 막는다. 데모에 인라인 `<script>`나 `style=""` 속성, 외부 CDN을 넣으면 막히므로 파일로 분리한다.
