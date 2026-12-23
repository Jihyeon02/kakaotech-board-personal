package com.stella.board.global.exception;

import com.stella.board.global.ErrorCode;
import lombok.Getter;
import org.springframework.http.HttpStatus;

// 도메인별 사용자 정의 예외가 공통 오류 코드를 담아 전달할 때 사용할 임시 기반 예외 클래스
@Getter
public class tempException extends RuntimeException {

    // Handler가 오류 응답과 HTTP 상태를 결정할 때 참조할 공통 오류 코드
    private final ErrorCode errorCode;

    public tempException(ErrorCode errorCode) {
        // RuntimeException의 기본 메시지로 오류 코드의 사용자용 메시지를 설정한다.
        super(errorCode.getMessage());
        this.errorCode = errorCode;
    }

    // HTTP 상태는 오류 코드에 이미 정의되어 있어 별도 필드로 중복 저장하지 않는다.
    public HttpStatus getStatus() {
        return errorCode.getStatus();
    }
}
