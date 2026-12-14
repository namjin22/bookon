<%@ page contentType="text/html; charset=UTF-8" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<%@ taglib prefix="fmt" uri="jakarta.tags.fmt" %>
<c:set var="ctx" value="${pageContext.request.contextPath}"/>
<c:set var="activeMenu" value="home"/>
<%-- 요청 언어와 관계없이 1,248처럼 쉼표를 찍기 위해 로케일 고정 --%>
<fmt:setLocale value="ko_KR"/>
<c:set var="overdue" value="${empty overdueCount ? 0 : overdueCount}"/>
<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>대시보드 | 도서 대출 관리</title>
<link rel="stylesheet" href="${ctx}/css/style.css">
<script src="${ctx}/js/app.js" defer></script>
</head>
<body>
<%@ include file="/WEB-INF/include/header.jspf" %>
<main class="container">
<div class="page-heading"><div><h1 class="page-title">대시보드</h1><p class="page-description">도서와 학생, 대출 현황을 한눈에 확인합니다. 카드를 누르면 해당 목록으로 이동합니다.</p></div></div>

<c:if test="${not empty error}"><p class="message message-error"><c:out value="${error}"/></p></c:if>

<div class="card-grid">
<a class="card card-blue" href="${ctx}/book/list"><div class="stat-label">전체 도서</div><div class="stat-value"><fmt:formatNumber value="${empty totalBookCount ? 0 : totalBookCount}"/><span class="stat-unit">권</span></div><div class="stat-foot">보유 권수 합계</div></a>
<a class="card card-green" href="${ctx}/book/list"><div class="stat-label">대출 가능</div><div class="stat-value"><fmt:formatNumber value="${empty availableBookCount ? 0 : availableBookCount}"/><span class="stat-unit">권</span></div><div class="stat-foot">지금 빌릴 수 있는 권수</div></a>
<a class="card card-orange" href="${ctx}/loan/list?status=UNRETURNED"><div class="stat-label">대출 중</div><div class="stat-value"><fmt:formatNumber value="${empty loanedCount ? 0 : loanedCount}"/><span class="stat-unit">권</span></div><div class="stat-foot">반납되지 않은 대출</div></a>
<a class="card card-red${overdue > 0 ? ' has-alert' : ''}" href="${ctx}/loan/list?status=OVERDUE"><div class="stat-label">연체 도서</div><div class="stat-value"><fmt:formatNumber value="${overdue}"/><span class="stat-unit">권</span></div><div class="stat-foot"><c:choose><c:when test="${overdue > 0}"><span class="text-danger">반납 독촉이 필요합니다</span></c:when><c:otherwise>연체 없음</c:otherwise></c:choose></div></a>
</div>

<section class="panel"><div class="panel-header"><h2 class="panel-title">최근 대출 내역</h2><a class="button button-small button-ghost" href="${ctx}/loan/list">전체 보기 →</a></div><div class="table-wrap"><table class="data-table">
<thead><tr><th>도서</th><th>학생</th><th>대출일</th><th>상태</th></tr></thead>
<tbody>
<c:forEach items="${recentLoans}" var="loan">
<tr${loan.overdue ? ' class="row-overdue"' : ''}>
<td><span class="cell-main"><c:out value="${loan.bookTitle}"/></span><span class="cell-sub"><span class="code"><c:out value="${loan.bookId}"/></span></span></td>
<td><span class="cell-main"><c:out value="${loan.studentName}"/></span><span class="cell-sub"><span class="card-no"><c:out value="${loan.cardNo}"/></span></span></td>
<td><c:out value="${loan.loanDate}"/></td>
<td><c:choose>
<c:when test="${loan.returnYn == 'Y'}"><span class="badge badge-secondary">반납 완료</span></c:when>
<c:when test="${loan.overdue}"><span class="badge badge-danger">연체 <c:out value="${loan.overdueDays}"/>일</span></c:when>
<c:otherwise><span class="badge badge-warning">대출 중</span></c:otherwise>
</c:choose></td>
</tr>
</c:forEach>
<c:if test="${empty recentLoans}">
<tr><td colspan="4" class="empty-state">최근 대출 내역이 없습니다.<br><a class="button button-primary" href="${ctx}/loan/list#borrow">첫 대출 등록하기</a></td></tr>
</c:if>
</tbody></table></div></section>

<section class="panel"><div class="panel-header"><h2 class="panel-title">바로가기</h2></div><div class="panel-content quick-links">
<a class="quick-link" href="${ctx}/loan/list#borrow"><strong>대출 등록</strong><span>대출 번호나 이름으로 학생을 찾아 도서를 빌려 줍니다.</span></a>
<a class="quick-link" href="${ctx}/student/form"><strong>학생 등록</strong><span>등록하면 대출 번호가 자동으로 부여됩니다.</span></a>
<a class="quick-link" href="${ctx}/book/form"><strong>도서 등록</strong><span>분류번호(KDC)로 도서 코드를 만듭니다.</span></a>
</div></section>
</main>
</body>
</html>
