package com.stella.board.friend.dto;

import com.stella.board.friend.RequestStatus;

import java.time.LocalDateTime;

public record FriendApplyingUserDto(
        Long requestId,
        Long senderId,
        String senderNickname,
        String senderProfileUrl,
        LocalDateTime requestedAt,
        RequestStatus status
) {
}
