package com.bookon.util;

import java.util.List;

// 목록을 한 화면에 PAGE_SIZE개씩 나눕니다. 목록 크기가 수백 건 수준이라 SQL에서 자르지 않고 메모리에서 나눕니다.
// 화면(JSP)은 items로 표를 그리고, page·totalPages로 페이지 번호를 그립니다.
public final class Pager<T> {
    public static final int PAGE_SIZE = 15;
    // 현재 페이지 앞뒤로 보여 줄 페이지 번호 수
    private static final int WINDOW = 2;

    private final List<T> items;
    private final int page;
    private final int totalPages;
    private final int totalCount;

    private Pager(List<T> all, int requested) {
        this.totalCount = all.size();
        this.totalPages = Math.max(1, (totalCount + PAGE_SIZE - 1) / PAGE_SIZE);
        this.page = Math.min(Math.max(1, requested), totalPages);
        int from = (page - 1) * PAGE_SIZE;
        this.items = all.subList(from, Math.min(from + PAGE_SIZE, totalCount));
    }

    // page 파라미터가 없거나 숫자가 아니면 1페이지, 범위를 넘으면 마지막 페이지입니다.
    public static <T> Pager<T> of(List<T> all, String pageParam) {
        int requested = 1;
        if (pageParam != null && pageParam.matches("[1-9][0-9]{0,4}")) {
            requested = Integer.parseInt(pageParam);
        }
        return new Pager<>(all, requested);
    }

    public List<T> getItems() { return items; }
    public int getPage() { return page; }
    public int getTotalPages() { return totalPages; }
    public int getTotalCount() { return totalCount; }
    public int getStartPage() { return Math.max(1, page - WINDOW); }
    public int getEndPage() { return Math.min(totalPages, page + WINDOW); }
}
