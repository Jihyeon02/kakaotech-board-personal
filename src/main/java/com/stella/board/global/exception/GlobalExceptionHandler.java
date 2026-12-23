package com.stella.board.global.exception;

import com.stella.board.global.ErrorCode;
import com.stella.board.global.response.ErrorResponse;
import com.stella.board.friend.exception.FriendRelationNotFoundException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.time.LocalDateTime;
import java.util.NoSuchElementException;

import static com.stella.board.global.ErrorCode.*;

@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

    // 입력값 검증이나 요청 형식이 잘못된 경우 400 응답을 반환한다.
    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<ErrorResponse> handleIllegalArgumentException(IllegalArgumentException ex) {
        return toResponseEntity(BAD_REQUEST, ex.getMessage());
    }

    // 조회하려는 데이터가 존재하지 않는 경우 404 응답을 반환한다.
    @ExceptionHandler(NoSuchElementException.class)
    public ResponseEntity<ErrorResponse> handleNotFoundException(NoSuchElementException ex) {
        return toResponseEntity(NOT_FOUND, ex.getMessage());
    }

    // 친구 삭제 요청에서 관계를 찾지 못했을 때, 전용 예외를 404 응답으로 변환한다.
    @ExceptionHandler(FriendRelationNotFoundException.class)
    public ResponseEntity<ErrorResponse> handleFriendRelationNotFoundException(
            FriendRelationNotFoundException ex
    ) {
        return toResponseEntity(NOT_FOUND, ex.getMessage());
    }

    // 해당 URL에서 지원하지 않는 HTTP 메서드를 요청한 경우 405 응답을 반환한다.
    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ErrorResponse> handleMethodNotAllowedException(HttpRequestMethodNotSupportedException ex) {
        return toResponseEntity(METHOD_NOT_ALLOWED, ex.getMessage());
    }

    // Spring Security 인증 예외는 자격 증명 오류로 보고 401 응답을 반환한다.
    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<ErrorResponse> handleNoSuchMemberException(AuthenticationException ex) {
        return toResponseEntity(INVALID_CREDENTIALS, ex.getMessage());
    }

    // 위에서 처리하지 못한 예외는 상세 내용을 로그에만 남기고 일반적인 500 메시지를 반환한다.
    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponse> handleException(Exception ex) {
        log.error("처리되지 않은 서버 오류", ex);
        return toResponseEntity(INTERNAL_SERVER_ERROR, INTERNAL_SERVER_ERROR.getMessage());
    }

    // 오류 코드에 정의한 HTTP 상태와 오류 식별자를 응답 본문에 함께 담는다.
    private ResponseEntity<ErrorResponse> toResponseEntity(ErrorCode errorCode, String localMessage) {
        ErrorResponse response = new ErrorResponse(errorCode, LocalDateTime.now(), localMessage);
        return ResponseEntity.status(errorCode.getStatus()).body(response);
    }
}
