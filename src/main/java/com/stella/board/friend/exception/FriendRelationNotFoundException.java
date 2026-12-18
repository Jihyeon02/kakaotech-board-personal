package com.stella.board.friend.exception;

/**
 * 요청한 친구 관계가 없을 때 발생시키는 전용 예외다.
 * GlobalExceptionHandler가 이 예외를 HTTP 404 응답으로 변환한다.
 */
public class FriendRelationNotFoundException extends RuntimeException {

    public FriendRelationNotFoundException(String friendNickname) {
        super("친구 관계를 찾을 수 없습니다. nickname=" + friendNickname);
    }
}
