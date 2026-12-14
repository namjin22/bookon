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
<title>Book On</title>
<link rel="icon" href="${ctx}/img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${ctx}/css/style.css">
<script src="${ctx}/js/app.js" defer></script>
</head>
<body>
<%@ include file="/WEB-INF/include/header.jspf" %>
<main class="container">
<div class="page-heading"><h1 class="page-title">대출 현황</h1><div class="page-actions"><a class="button button-primary" href="${ctx}/loan/list#borrow">대출 등록</a></div></div>

<c:if test="${not empty error}"><p class="message message-error"><c:out value="${error}"/></p></c:if>

<div class="summary">
<a class="summary-item" href="${ctx}/book/list"><div class="summary-label">보유 도서</div><div class="summary-value"><fmt:formatNumber value="${empty totalBookCount ? 0 : totalBookCount}"/><small>권</small></div></a>
<a class="summary-item" href="${ctx}/book/list"><div class="summary-label">대출 가능</div><div class="summary-value"><fmt:formatNumber value="${empty availableBookCount ? 0 : availableBookCount}"/><small>권</small></div></a>
<a class="summary-item" href="${ctx}/loan/list?status=UNRETURNED"><div class="summary-label">대출 중</div><div class="summary-value"><fmt:formatNumber value="${empty loanedCount ? 0 : loanedCount}"/><small>권</small></div></a>
<a class="summary-item${overdue > 0 ? ' alert' : ''}" href="${ctx}/loan/list?status=OVERDUE"><div class="summary-label">연체</div><div class="summary-value"><fmt:formatNumber value="${overdue}"/><small>권</small></div></a>
</div>

<section class="panel"><div class="panel-header"><h2 class="panel-title">최근 대출</h2><a class="button button-small button-ghost" href="${ctx}/loan/list">전체 보기</a></div><div class="table-wrap"><table class="data-table">
<thead><tr><th>도서</th><th>대출 번호</th><th>이름</th><th class="col-optional">대출일</th><th>반납 예정일</th><th>상태</th></tr></thead>
<tbody>
<c:forEach items="${recentLoans}" var="loan">
<tr${loan.overdue ? ' class="row-overdue"' : ''}>
<td><span class="cell-main"><c:out value="${loan.bookTitle}"/></span><span class="cell-sub code"><c:out value="${loan.bookId}"/></span></td>
<td><span class="card-no"><c:out value="${loan.cardNo}"/></span></td>
<td><c:out value="${loan.studentName}"/></td>
<td class="col-optional num"><c:out value="${loan.loanDate}"/></td>
<td class="num"><c:out value="${loan.dueDate}"/></td>
<td><c:choose>
<c:when test="${loan.returnYn == 'Y'}"><span class="badge badge-secondary">반납</span></c:when>
<c:when test="${loan.overdue}"><span class="badge badge-danger">연체 <c:out value="${loan.overdueDays}"/>일</span></c:when>
<c:otherwise><span class="badge badge-warning">대출 중</span></c:otherwise>
</c:choose></td>
</tr>
</c:forEach>
<c:if test="${empty recentLoans}">
<tr><td colspan="6" class="empty-state">대출 기록이 없습니다.</td></tr>
</c:if>
</tbody></table></div></section>
</main>
<%@ include file="/WEB-INF/include/footer.jspf" %>
</body>
</html>
