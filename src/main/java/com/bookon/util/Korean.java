package com.bookon.util;

// 한국어 조사 붙이기. "도서명을", "저자를"처럼 앞 글자의 받침에 맞춰 고릅니다.
public final class Korean {
    private Korean() { }

    // withFinal: 받침이 있을 때(을/은/이), withoutFinal: 받침이 없을 때(를/는/가)
    public static String josa(String word, String withFinal, String withoutFinal) {
        if (word == null || word.isEmpty()) return "";
        char last = word.charAt(word.length() - 1);
        boolean hasFinal = last >= 0xAC00 && last <= 0xD7A3 && (last - 0xAC00) % 28 != 0;
        return word + (hasFinal ? withFinal : withoutFinal);
    }
}
