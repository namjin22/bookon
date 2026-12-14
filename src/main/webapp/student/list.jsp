<%@ page contentType="text/html; charset=UTF-8" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<c:set var="ctx" value="${pageContext.request.contextPath}"/>
<c:set var="activeMenu" value="student"/>
<c:set var="pagerAction" value="/student/list"/>
<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>학생 | Book On</title>
<link rel="icon" href="${ctx}/img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${ctx}/css/style.css">
<script src="${ctx}/js/app.js" defer></script>
</head>
<body>
<%@ include file="/WEB-INF/include/header.jspf" %>
<main class="container">
<div class="page-heading"><h1 class="page-title">학생</h1><div class="page-actions"><a class="button button-primary" href="${ctx}/student/form">학생 등록</a></div></div>

<c:choose>
<c:when test="${param.msg == 'saved'}"><p class="message message-success" data-dismissible><span>학생을 등록했습니다.<c:if test="${not empty param.cardNo}"> 대출 번호 <strong class="card-no"><c:out value="${param.cardNo}"/></strong></c:if></span></p></c:when>
<c:when test="${param.msg == 'updated'}"><p class="message message-success" data-dismissible><span>학생 정보를 수정했습니다.</span></p></c:when>
<c:when test="${param.msg == 'deleted'}"><p class="message message-success" data-dismissible><span>학생을 삭제했습니다.</span></p></c:when>
</c:choose>
<c:if test="${not empty error}"><p class="message message-error"><c:out value="${error}"/></p></c:if>

<div class="toolbar">
<form class="search-form" action="${ctx}/student/list" method="get" role="search">
<label class="sr-only" for="keyword">학생 검색</label>
<input class="search-input" id="keyword" name="keyword" type="search" placeholder="대출 번호 또는 이름" value="<c:out value="${param.keyword}"/>">
<button class="button button-secondary" type="submit">검색</button>
<c:if test="${not empty param.keyword}"><a class="button button-ghost" href="${ctx}/student/list">초기화</a></c:if>
</form>
</div>

<section class="panel"><div class="panel-header"><h2 class="panel-title">학생 목록</h2><span class="panel-count">${pager.totalCount}명</span></div><div class="table-wrap"><table class="data-table">
<thead><tr><th>대출 번호</th><th>이름</th><th class="col-optional">연락처</th><th>상태</th><th>대출</th><th>관리</th></tr></thead>
<tbody>
<c:forEach items="${students}" var="student">
<tr${param.msg == 'saved' and param.cardNo == student.cardNo ? ' class="row-highlight"' : ''}>
<td><span class="card-no"><c:out value="${student.cardNo}"/></span></td>
<td><span class="cell-main"><c:out value="${student.studentName}"/></span></td>
<td class="col-optional num"><c:out value="${empty student.phone ? '-' : student.phone}"/></td>
<%-- 상태 우선순위: 이용 안 함 > 대출 정지 > 연체 중 > 이용 가능 (contract §8-2) --%>
<td><c:choose>
<c:when test="${student.useYn == 'N'}"><span class="badge badge-secondary">이용 안 함</span></c:when>
<c:when test="${student.penalized}"><span class="badge badge-danger">대출 정지</span><span class="loan-count"><c:out value="${student.penaltyEndDate}"/>부터 가능</span></c:when>
<c:when test="${student.overdueCount > 0}"><span class="badge badge-warning">연체 <c:out value="${student.overdueCount}"/>권</span></c:when>
<c:otherwise><span class="badge badge-success">이용 가능</span></c:otherwise>
</c:choose></td>
<td class="num"><span class="${student.loanCount >= maxLoanCount ? 'full' : ''}"><c:out value="${student.loanCount}"/> / <c:out value="${maxLoanCount}"/></span></td>
<td><div class="cell-actions"><a class="button button-small button-secondary" href="${ctx}/student/form?id=<c:out value="${student.studentId}"/>">수정</a>
<form action="${ctx}/student/delete" method="post"><input type="hidden" name="studentId" value="<c:out value="${student.studentId}"/>"><button class="button button-small button-danger" type="submit" data-confirm="<c:out value="${student.cardNo}"/> <c:out value="${student.studentName}"/> 학생을 삭제할까요?">삭제</button></form></div></td>
</tr>
</c:forEach>
<c:if test="${empty students}">
<tr><td colspan="6" class="empty-state"><c:out value="${not empty param.keyword ? '검색 결과가 없습니다.' : '등록된 학생이 없습니다.'}"/></td></tr>
</c:if>
</tbody></table></div>
<%@ include file="/WEB-INF/include/pager.jspf" %>
</section>
</main>
<%@ include file="/WEB-INF/include/footer.jspf" %>
</body>
</html>
