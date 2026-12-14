<%@ page contentType="text/html; charset=UTF-8" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<%@ taglib prefix="fn" uri="jakarta.tags.functions" %>
<c:set var="ctx" value="${pageContext.request.contextPath}"/>
<c:set var="activeMenu" value="loan"/>
<c:set var="pagerAction" value="/loan/list"/>
<%-- statusFilter: 서블릿이 실제로 조회한 상태 (잘못된 값이면 ALL) --%>
<c:set var="currentStatus" value="${empty statusFilter ? 'ALL' : statusFilter}"/>
<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>대출 | Book On</title>
<link rel="icon" href="${ctx}/img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${ctx}/css/style.css">
<script src="${ctx}/js/app.js" defer></script>
</head>
<body>
<%@ include file="/WEB-INF/include/header.jspf" %>
<main class="container">
<div class="page-heading"><h1 class="page-title">대출</h1></div>

<c:choose>
<c:when test="${param.msg == 'borrowed'}"><p class="message message-success" data-dismissible><span>대출을 등록했습니다.</span></p></c:when>
<c:when test="${param.msg == 'returned'}"><p class="message message-success" data-dismissible><span>반납했습니다.</span></p></c:when>
<c:when test="${param.msg == 'returnedLate'}"><p class="message message-info" data-dismissible><span>반납했습니다. <c:out value="${param.days}"/>일 연체로 대출 정지 <c:out value="${param.days}"/>일이 추가됐습니다.</span></p></c:when>
<c:when test="${param.msg == 'alreadyReturned'}"><p class="message message-info" data-dismissible><span>이미 반납된 대출입니다.</span></p></c:when>
</c:choose>
<c:if test="${not empty error}"><p class="message message-error"><c:out value="${error}"/></p></c:if>

<section class="panel" id="borrow"><div class="panel-header"><h2 class="panel-title">대출 등록</h2><c:if test="${maxLoanCount > 0}"><span class="panel-count">1인 최대 <c:out value="${maxLoanCount}"/>권</span></c:if></div><div class="panel-content">
<form action="${ctx}/loan/borrow" method="post" data-disable-submit novalidate>
<div class="form-grid">
<div class="form-group"><label for="studentId">학생 <span>*</span></label>
<div class="field-stack">
<label class="sr-only" for="studentFilter">학생 찾기</label>
<input class="form-input" id="studentFilter" type="search" placeholder="대출 번호 또는 이름" autocomplete="off" data-filter-for="studentId" aria-describedby="studentFilter-count">
<select class="form-select" id="studentId" name="studentId" data-validate="required" required aria-describedby="studentId-hint studentId-error">
<option value="">선택</option>
<%-- 표시 우선순위는 학생 목록과 같다: 대출 정지 > 연체 > 한도. data-state·data-note는 고른 뒤 아래 안내에 쓴다. --%>
<c:forEach items="${activeStudents}" var="s">
<c:choose>
<c:when test="${s.penalized}"><c:set var="state" value="penalized"/><c:set var="label" value="대출 정지"/><c:set var="note" value="대출 정지 중 · ${s.penaltyEndDate}부터 가능"/></c:when>
<c:when test="${s.overdueCount > 0}"><c:set var="state" value="overdue"/><c:set var="label" value="연체"/><c:set var="note" value="연체 도서 ${s.overdueCount}권 · 반납 후 대출 가능"/></c:when>
<c:when test="${maxLoanCount > 0 and s.loanCount >= maxLoanCount}"><c:set var="state" value="limit"/><c:set var="label" value="${s.loanCount}/${maxLoanCount}"/><c:set var="note" value="대출 한도(${maxLoanCount}권) 도달"/></c:when>
<c:otherwise><c:set var="state" value="ok"/><c:set var="label" value="${s.loanCount}/${maxLoanCount}"/><c:set var="note" value="대출 가능 · ${s.loanCount}/${maxLoanCount}권"/></c:otherwise>
</c:choose>
<option value="<c:out value="${s.studentId}"/>" data-state="${state}" data-note="<c:out value="${note}"/>" data-search="<c:out value="${fn:toLowerCase(s.cardNo)} ${fn:toLowerCase(s.studentName)}"/>"${param.studentId == s.studentId ? ' selected' : ''}><c:out value="${s.cardNo}"/> <c:out value="${s.studentName}"/> (<c:out value="${label}"/>)</option>
</c:forEach>
</select>
<span class="field-note" id="studentFilter-count" aria-live="polite"></span>
</div>
<span class="field-hint" id="studentId-hint" aria-live="polite"></span>
<span class="form-error" id="studentId-error"></span></div>

<div class="form-group"><label for="bookId">도서 <span>*</span></label>
<div class="field-stack">
<label class="sr-only" for="bookFilter">도서 찾기</label>
<input class="form-input" id="bookFilter" type="search" placeholder="도서명 또는 도서 코드" autocomplete="off" data-filter-for="bookId" aria-describedby="bookFilter-count">
<select class="form-select" id="bookId" name="bookId" data-validate="required" required aria-describedby="bookId-error">
<option value="">선택</option>
<c:forEach items="${availableBooks}" var="b"><option value="<c:out value="${b.bookId}"/>" data-search="<c:out value="${b.bookId} ${fn:toLowerCase(b.title)}"/>"${param.bookId == b.bookId ? ' selected' : ''}><c:out value="${b.bookId}"/> <c:out value="${b.title}"/> (<c:out value="${b.availQty}"/>권)</option></c:forEach>
</select>
<span class="field-note" id="bookFilter-count" aria-live="polite"></span>
</div>
<span class="form-error" id="bookId-error"></span></div>

<div class="form-group"><label for="dueDate">반납 예정일 <span>*</span></label><input class="form-input" type="date" id="dueDate" name="dueDate" data-validate="required" required aria-describedby="dueDate-error" value="<c:out value="${param.dueDate}"/>">
<div class="chips" role="group" aria-label="반납 예정일"><button class="chip" type="button" data-due-days="7">1주</button><button class="chip" type="button" data-due-days="14">2주</button><button class="chip" type="button" data-due-days="21">3주</button></div>
<span class="form-error" id="dueDate-error"></span></div>
</div>

<div class="form-actions"><button class="button button-primary" type="submit">대출 등록</button></div>
</form></div></section>

<div class="toolbar">
<%-- 상태 탭: 링크 대신 GET 폼 버튼을 써서 검색어를 그대로 유지한다 (URL 인코딩·jsessionid 문제 없음) --%>
<form class="tabs" action="${ctx}/loan/list" method="get" role="group" aria-label="대출 상태">
<c:if test="${not empty param.keyword}"><input type="hidden" name="keyword" value="<c:out value="${param.keyword}"/>"></c:if>
<c:forTokens items="ALL:전체,UNRETURNED:대출 중,OVERDUE:연체,RETURNED:반납" delims="," var="tab">
<c:set var="tabCode" value="${fn:substringBefore(tab, ':')}"/>
<button class="tab${currentStatus == tabCode ? ' active' : ''}" type="submit" name="status" value="${tabCode}" aria-pressed="${currentStatus == tabCode}"><c:out value="${fn:substringAfter(tab, ':')}"/></button>
</c:forTokens>
</form>
<form class="search-form" action="${ctx}/loan/list" method="get" role="search">
<input type="hidden" name="status" value="<c:out value="${currentStatus}"/>">
<label class="sr-only" for="keyword">대출 검색</label>
<input class="search-input" id="keyword" name="keyword" type="search" placeholder="도서명, 이름, 대출 번호" value="<c:out value="${param.keyword}"/>">
<button class="button button-secondary" type="submit">검색</button>
<c:if test="${not empty param.keyword}"><a class="button button-ghost" href="${ctx}/loan/list?status=<c:out value="${currentStatus}"/>">초기화</a></c:if>
</form>
</div>

<section class="panel"><div class="panel-header"><h2 class="panel-title">대출 기록</h2><span class="panel-count">${pager.totalCount}건</span></div><div class="table-wrap"><table class="data-table">
<thead><tr><th>도서</th><th>대출 번호</th><th>이름</th><th class="col-optional">대출일</th><th>반납 예정일</th><th>상태</th><th></th></tr></thead>
<tbody>
<c:forEach items="${loans}" var="loan">
<tr${loan.overdue ? ' class="row-overdue"' : ''}>
<td><span class="cell-main"><c:out value="${loan.bookTitle}"/></span><span class="cell-sub code"><c:out value="${loan.bookId}"/></span></td>
<td><span class="card-no"><c:out value="${loan.cardNo}"/></span></td>
<td><c:out value="${loan.studentName}"/></td>
<td class="col-optional num"><c:out value="${loan.loanDate}"/></td>
<td class="num"><c:out value="${loan.dueDate}"/><c:if test="${loan.returnYn == 'Y'}"><span class="cell-sub">반납 <c:out value="${loan.returnDate}"/></span></c:if></td>
<td><c:choose>
<c:when test="${loan.returnYn == 'Y'}"><span class="badge badge-secondary">반납</span></c:when>
<c:when test="${loan.overdue}"><span class="badge badge-danger">연체 <c:out value="${loan.overdueDays}"/>일</span></c:when>
<c:otherwise><span class="badge badge-warning">대출 중</span></c:otherwise>
</c:choose></td>
<td><c:if test="${loan.returnYn != 'Y'}"><form action="${ctx}/loan/return" method="post"><input type="hidden" name="loanId" value="<c:out value="${loan.loanId}"/>"><button class="button button-small button-secondary" type="submit" data-confirm="‘<c:out value="${loan.bookTitle}"/>’ (<c:out value="${loan.cardNo}"/> <c:out value="${loan.studentName}"/>) 반납할까요?">반납</button></form></c:if></td>
</tr>
</c:forEach>
<c:if test="${empty loans}">
<tr><td colspan="7" class="empty-state"><c:out value="${not empty param.keyword or currentStatus != 'ALL' ? '조건에 맞는 대출 기록이 없습니다.' : '대출 기록이 없습니다.'}"/></td></tr>
</c:if>
</tbody></table></div>
<%@ include file="/WEB-INF/include/pager.jspf" %>
</section>
</main>
<%@ include file="/WEB-INF/include/footer.jspf" %>
</body>
</html>
