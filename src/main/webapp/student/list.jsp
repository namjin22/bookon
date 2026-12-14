<%@ page contentType="text/html; charset=UTF-8" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<%@ taglib prefix="fn" uri="jakarta.tags.functions" %>
<c:set var="ctx" value="${pageContext.request.contextPath}"/>
<c:set var="activeMenu" value="student"/>
<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>학생 목록 | 도서 대출 관리</title>
<link rel="stylesheet" href="${ctx}/css/style.css">
<script src="${ctx}/js/app.js" defer></script>
</head>
<body>
<%@ include file="/WEB-INF/include/header.jspf" %>
<main class="container">
<div class="page-heading"><div><h1 class="page-title">학생 목록</h1><p class="page-description">학생은 <strong>대출 번호 + 이름</strong>으로 구분합니다. 대출 번호는 등록할 때 자동으로 부여됩니다.</p></div>
<div class="page-actions"><a class="button button-primary" href="${ctx}/student/form">+ 학생 등록</a></div></div>

<c:choose>
<c:when test="${param.msg == 'saved'}"><p class="message message-success" data-dismissible><span>학생이 등록되었습니다.<c:if test="${not empty param.cardNo}"> 부여된 대출 번호는 <strong><c:out value="${param.cardNo}"/></strong>입니다.</c:if></span></p></c:when>
<c:when test="${param.msg == 'updated'}"><p class="message message-success" data-dismissible><span>학생 정보가 수정되었습니다.</span></p></c:when>
<c:when test="${param.msg == 'deleted'}"><p class="message message-success" data-dismissible><span>학생이 삭제되었습니다.</span></p></c:when>
</c:choose>
<c:if test="${not empty error}"><p class="message message-error"><c:out value="${error}"/></p></c:if>

<div class="toolbar">
<form class="search-form" action="${ctx}/student/list" method="get" data-url="/student/list" role="search">
<label class="sr-only" for="keyword">대출 번호 또는 학생 이름 검색</label>
<input class="search-input" id="keyword" name="keyword" type="search" placeholder="대출 번호 또는 이름 (예: 2026-0003, 김민준)" value="<c:out value="${param.keyword}"/>">
<button class="button button-primary" type="submit">검색</button>
<c:if test="${not empty param.keyword}"><a class="button button-ghost" href="${ctx}/student/list">초기화</a></c:if>
</form>
</div>

<section class="panel"><div class="panel-header"><h2 class="panel-title">학생 목록</h2><span class="panel-count"><c:if test="${not empty param.keyword}">‘<c:out value="${param.keyword}"/>’ 검색 결과 · </c:if>${fn:length(students)}명</span></div><div class="table-wrap"><table class="data-table">
<thead><tr><th>대출 번호</th><th>이름</th><th class="col-optional">연락처</th><th>상태</th><th>대출 현황</th><th>관리</th></tr></thead>
<tbody>
<c:forEach items="${students}" var="student">
<tr${param.msg == 'saved' and param.cardNo == student.cardNo ? ' class="row-highlight"' : ''}>
<td><span class="card-no"><c:out value="${student.cardNo}"/></span></td>
<td><span class="cell-main"><c:out value="${student.studentName}"/></span></td>
<td class="col-optional"><c:out value="${empty student.phone ? '-' : student.phone}"/></td>
<%-- 상태 우선순위: 이용 안 함 > 대출 정지 > 연체 중 > 이용 가능 (contract §8-2) --%>
<td><c:choose>
<c:when test="${student.useYn == 'N'}"><span class="badge badge-secondary">이용 안 함</span></c:when>
<c:when test="${student.penalized}"><span class="badge badge-danger">대출 정지</span><span class="loan-count"><c:out value="${student.penaltyEndDate}"/>부터 대출 가능</span></c:when>
<c:when test="${student.overdueCount > 0}"><span class="badge badge-warning">연체 중</span><span class="loan-count">연체 <c:out value="${student.overdueCount}"/>권</span></c:when>
<c:otherwise><span class="badge badge-success">이용 가능</span></c:otherwise>
</c:choose></td>
<td><c:out value="${student.loanCount}"/> / <c:out value="${maxLoanCount}"/>권<span class="meter${student.loanCount >= maxLoanCount ? ' full' : ''}" aria-hidden="true"><c:forEach begin="1" end="${maxLoanCount}" var="i"><i class="${i <= student.loanCount ? 'on' : ''}"></i></c:forEach></span></td>
<td><div class="cell-actions"><a class="button button-small button-secondary" href="${ctx}/student/form?id=<c:out value="${student.studentId}"/>">수정</a>
<form action="${ctx}/student/delete" method="post" data-url="/student/delete"><input type="hidden" name="studentId" value="<c:out value="${student.studentId}"/>"><button class="button button-small button-danger" type="submit" data-confirm="<c:out value="${student.cardNo}"/> <c:out value="${student.studentName}"/> 학생을 삭제할까요?">삭제</button></form></div></td>
</tr>
</c:forEach>
<c:if test="${empty students}">
<tr><td colspan="6" class="empty-state"><c:choose><c:when test="${not empty param.keyword}">검색 결과가 없습니다. 대출 번호 일부(예: 0003)나 이름으로 다시 검색해 보세요.</c:when><c:otherwise>등록된 학생이 없습니다.<br><a class="button button-primary" href="${ctx}/student/form">학생 등록하기</a></c:otherwise></c:choose></td></tr>
</c:if>
</tbody></table></div></section>
</main>
</body>
</html>
