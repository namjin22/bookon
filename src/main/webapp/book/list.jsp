<%@ page contentType="text/html; charset=UTF-8" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<c:set var="ctx" value="${pageContext.request.contextPath}"/>
<c:set var="activeMenu" value="book"/>
<c:set var="pagerAction" value="/book/list"/>
<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>도서 | Book On</title>
<link rel="icon" href="${ctx}/img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${ctx}/css/style.css">
<script src="${ctx}/js/app.js" defer></script>
</head>
<body>
<%@ include file="/WEB-INF/include/header.jspf" %>
<main class="container">
<div class="page-heading"><h1 class="page-title">도서</h1><div class="page-actions"><a class="button button-primary" href="${ctx}/book/form">도서 등록</a></div></div>

<c:choose>
<c:when test="${param.msg == 'saved'}"><p class="message message-success" data-dismissible><span>도서를 등록했습니다.</span></p></c:when>
<c:when test="${param.msg == 'updated'}"><p class="message message-success" data-dismissible><span>도서 정보를 수정했습니다.</span></p></c:when>
<c:when test="${param.msg == 'deleted'}"><p class="message message-success" data-dismissible><span>도서를 삭제했습니다.</span></p></c:when>
</c:choose>
<c:if test="${not empty error}"><p class="message message-error"><c:out value="${error}"/></p></c:if>

<div class="toolbar">
<form class="search-form" action="${ctx}/book/list" method="get" role="search">
<label class="sr-only" for="keyword">도서 검색</label>
<input class="search-input" id="keyword" name="keyword" type="search" placeholder="도서명, 저자, 도서 코드" value="<c:out value="${param.keyword}"/>">
<button class="button button-secondary" type="submit">검색</button>
<c:if test="${not empty param.keyword}"><a class="button button-ghost" href="${ctx}/book/list">초기화</a></c:if>
</form>
</div>

<section class="panel"><div class="panel-header"><h2 class="panel-title">도서 목록</h2><span class="panel-count">${pager.totalCount}종</span></div><div class="table-wrap"><table class="data-table">
<thead><tr><th>도서 코드</th><th>도서명</th><th class="col-optional">저자</th><th class="col-optional">출판사</th><th>대출 가능</th><th>관리</th></tr></thead>
<tbody>
<c:forEach items="${books}" var="book">
<tr>
<td><span class="code"><c:out value="${book.bookId}"/></span></td>
<td><span class="cell-main"><c:out value="${book.title}"/></span></td>
<td class="col-optional"><c:out value="${book.author}"/></td>
<td class="col-optional"><c:out value="${empty book.publisher ? '-' : book.publisher}"/></td>
<td class="num"><c:choose><c:when test="${book.availQty > 0}"><c:out value="${book.availQty}"/> / <c:out value="${book.totalQty}"/></c:when><c:otherwise><span class="full">0 / <c:out value="${book.totalQty}"/></span></c:otherwise></c:choose></td>
<td><div class="cell-actions"><a class="button button-small button-secondary" href="${ctx}/book/form?id=<c:out value="${book.bookId}"/>">수정</a>
<form action="${ctx}/book/delete" method="post"><input type="hidden" name="bookId" value="<c:out value="${book.bookId}"/>"><button class="button button-small button-danger" type="submit" data-confirm="‘<c:out value="${book.title}"/>’ 도서를 삭제할까요?">삭제</button></form></div></td>
</tr>
</c:forEach>
<c:if test="${empty books}">
<tr><td colspan="6" class="empty-state"><c:out value="${not empty param.keyword ? '검색 결과가 없습니다.' : '등록된 도서가 없습니다.'}"/></td></tr>
</c:if>
</tbody></table></div>
<%@ include file="/WEB-INF/include/pager.jspf" %>
</section>
</main>
<%@ include file="/WEB-INF/include/footer.jspf" %>
</body>
</html>
