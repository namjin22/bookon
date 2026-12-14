package com.bookon.model;

import java.sql.Date;

public class Loan {
    private int loanId;
    private int studentId;
    private String bookId;
    private Date loanDate;
    private Date dueDate;
    private String returnYn;
    private Date returnDate;
    private String studentName;
    private String bookTitle;
    private String cardNo;
    private boolean overdue;
    private int overdueDays;

    // loanId 값을 읽습니다.
    public int getLoanId() {
        return loanId;
    }

    // loanId 값을 저장합니다.
    public void setLoanId(int loanId) {
        this.loanId = loanId;
    }

    // studentId 값을 읽습니다.
    public int getStudentId() {
        return studentId;
    }

    // studentId 값을 저장합니다.
    public void setStudentId(int studentId) {
        this.studentId = studentId;
    }

    // bookId 값을 읽습니다.
    public String getBookId() {
        return bookId;
    }

    // bookId 값을 저장합니다.
    public void setBookId(String bookId) {
        this.bookId = bookId;
    }

    // loanDate 값을 읽습니다.
    public Date getLoanDate() {
        return loanDate;
    }

    // loanDate 값을 저장합니다.
    public void setLoanDate(Date loanDate) {
        this.loanDate = loanDate;
    }

    // dueDate 값을 읽습니다.
    public Date getDueDate() {
        return dueDate;
    }

    // dueDate 값을 저장합니다.
    public void setDueDate(Date dueDate) {
        this.dueDate = dueDate;
    }

    // returnYn 값을 읽습니다.
    public String getReturnYn() {
        return returnYn;
    }

    // returnYn 값을 저장합니다.
    public void setReturnYn(String returnYn) {
        this.returnYn = returnYn;
    }

    // returnDate 값을 읽습니다.
    public Date getReturnDate() {
        return returnDate;
    }

    // returnDate 값을 저장합니다.
    public void setReturnDate(Date returnDate) {
        this.returnDate = returnDate;
    }

    // studentName 값을 읽습니다.
    public String getStudentName() {
        return studentName;
    }

    // studentName 값을 저장합니다.
    public void setStudentName(String studentName) {
        this.studentName = studentName;
    }

    // bookTitle 값을 읽습니다.
    public String getBookTitle() {
        return bookTitle;
    }

    // bookTitle 값을 저장합니다.
    public void setBookTitle(String bookTitle) {
        this.bookTitle = bookTitle;
    }

    // cardNo(학생의 대출 번호) 값을 읽습니다.
    public String getCardNo() {
        return cardNo;
    }

    // cardNo(학생의 대출 번호) 값을 저장합니다.
    public void setCardNo(String cardNo) {
        this.cardNo = cardNo;
    }

    // overdue 값을 읽습니다.
    public boolean isOverdue() {
        return overdue;
    }

    // overdue 값을 저장합니다.
    public void setOverdue(boolean overdue) {
        this.overdue = overdue;
    }

    // 미반납 연체 건의 연체일수(오늘 - 반납 예정일)입니다. 연체가 아니면 0입니다.
    public int getOverdueDays() {
        return overdueDays;
    }

    // overdueDays 값을 저장합니다.
    public void setOverdueDays(int overdueDays) {
        this.overdueDays = overdueDays;
    }
}
