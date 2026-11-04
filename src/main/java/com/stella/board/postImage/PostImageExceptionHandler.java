package com.stella.board.postImage;

import com.stella.board.global.ErrorCode;
import com.stella.board.global.response.ErrorResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.time.LocalDateTime;

import static com.stella.board.global.ErrorCode.*;

@Slf4j
@Order(Ordered.HIGHEST_PRECEDENCE)
@RestControllerAdvice(
        assignableTypes = PostImageController.class
)
public class PostImageExceptionHandler {

    @ExceptionHandler(InvalidPostImageException.class)
    public ResponseEntity<ErrorResponse> handleInvalidImage(
            InvalidPostImageException exception
    ) {
        return toResponseEntity(BAD_REQUEST, exception.getMessage());
    }

    @ExceptionHandler(PostImageNotFoundException.class)
    public ResponseEntity<ErrorResponse> handleImageNotFound(
            PostImageNotFoundException exception
    ) {
        return toResponseEntity(NOT_FOUND, exception.getMessage());
    }

    @ExceptionHandler(PostImageUploadException.class)
    public ResponseEntity<ErrorResponse> handleUploadFailure(
            PostImageUploadException exception
    ) {
        log.error("S3 이미지 업로드 실패", exception);

        return toResponseEntity(INTERNAL_SERVER_ERROR, "이미지 업로드 중 오류가 발생했습니다.");
    }

    // 공통 오류 코드의 HTTP 상태를 사용해 상태와 본문 코드가 서로 어긋나지 않게 한다.
    private ResponseEntity<ErrorResponse> toResponseEntity(ErrorCode errorCode, String localMessage) {
        ErrorResponse response = new ErrorResponse(errorCode, LocalDateTime.now(), localMessage);
        return ResponseEntity.status(errorCode.getStatus()).body(response);
    }
}
