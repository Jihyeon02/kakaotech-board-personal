package com.stella.board.global;

import org.springframework.http.HttpStatus;

/**
 * API에서 사용하는 오류 식별자와 기본 HTTP 응답 정보를 한곳에서 관리한다.
 * 각 Handler가 상태 코드를 따로 지정해 서로 다른 응답을 만드는 일을 막는다.
 */
public enum ErrorCode {

    BAD_REQUEST(HttpStatus.BAD_REQUEST, "잘못된 요청입니다."),
    NOT_FOUND(HttpStatus.NOT_FOUND, "요청한 데이터를 찾을 수 없습니다."),
    METHOD_NOT_ALLOWED(HttpStatus.METHOD_NOT_ALLOWED, "지원하지 않는 HTTP 메서드입니다."),
    INVALID_CREDENTIALS(HttpStatus.UNAUTHORIZED, "인증 정보가 올바르지 않습니다."),
    INTERNAL_SERVER_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "서버 내부 오류가 발생했습니다.");

    // 이 오류를 응답할 때 사용할 HTTP 상태 코드
    private final HttpStatus status;

    // 응답에 기본으로 사용할 사용자용 메시지
    private final String message;

    ErrorCode(HttpStatus status, String message) {
        this.status = status;
        this.message = message;
    }

    public HttpStatus getStatus() {
        return status;
    }

    public String getMessage() {
        return message;
    }
}
