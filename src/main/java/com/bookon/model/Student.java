package com.bookon.model;

import java.sql.Date;

public class Student {
    private Date penaltyEndDate;
    private boolean penalized;
    private int loanCount;
    private int overdueCount;

    public Date getPenaltyEndDate() { return penaltyEndDate; }
    public void setPenaltyEndDate(Date penaltyEndDate) { this.penaltyEndDate = penaltyEndDate; }
    public boolean isPenalized() { return penalized; }
    public void setPenalized(boolean penalized) { this.penalized = penalized; }
    public int getLoanCount() { return loanCount; }
    public void setLoanCount(int loanCount) { this.loanCount = loanCount; }
    public int getOverdueCount() { return overdueCount; }
    public void setOverdueCount(int overdueCount) { this.overdueCount = overdueCount; }
    private int studentId;
    // 대출 번호 (등록연도-순번, 예: 2026-0007). 등록할 때 StudentDAO가 정하고 바꾸지 않습니다.
    private String cardNo;
    private String studentName;
    private String phone;
    private String useYn;
    private Date regDate;

    // studentId 값을 읽습니다.
    public int getStudentId() {
        return studentId;
    }

    // studentId 값을 저장합니다.
    public void setStudentId(int studentId) {
        this.studentId = studentId;
    }

    // cardNo(대출 번호) 값을 읽습니다.
    public String getCardNo() {
        return cardNo;
    }

    // cardNo(대출 번호) 값을 저장합니다.
    public void setCardNo(String cardNo) {
        this.cardNo = cardNo;
    }

    // studentName 값을 읽습니다.
    public String getStudentName() {
        return studentName;
    }

    // studentName 값을 저장합니다.
    public void setStudentName(String studentName) {
        this.studentName = studentName;
    }

    // phone 값을 읽습니다.
    public String getPhone() {
        return phone;
    }

    // phone 값을 저장합니다.
    public void setPhone(String phone) {
        this.phone = phone;
    }

    // useYn 값을 읽습니다.
    public String getUseYn() {
        return useYn;
    }

    // useYn 값을 저장합니다.
    public void setUseYn(String useYn) {
        this.useYn = useYn;
    }

    // regDate 값을 읽습니다.
    public Date getRegDate() {
        return regDate;
    }

    // regDate 값을 저장합니다.
    public void setRegDate(Date regDate) {
        this.regDate = regDate;
    }
}
