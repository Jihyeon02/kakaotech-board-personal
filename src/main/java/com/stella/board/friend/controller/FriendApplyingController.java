package com.stella.board.friend.controller;

import com.stella.board.friend.dto.FriendApplyingUserDto;
import com.stella.board.friend.dto.FriendDto;
import com.stella.board.friend.service.FriendApplyingService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/friend-requests")
@RequiredArgsConstructor
public class FriendApplyingController {

    private final FriendApplyingService friendApplyingService;

    /** 로그인 사용자가 receiver에게 친구 신청을 보낸다. */
    @PostMapping("/{receiverId}")
    public ResponseEntity<Void> sendRequest(
            @AuthenticationPrincipal(expression = "userId") Long senderId,
            @PathVariable Long receiverId
    ) {
        friendApplyingService.postFriendApplying(senderId, receiverId);
        return ResponseEntity.status(HttpStatus.CREATED).build();
    }

    /** 로그인 사용자에게 들어온 대기 중 신청을 조회한다. */
    @GetMapping
    public ResponseEntity<List<FriendApplyingUserDto>> getFriendApplyingUserDtoList(
            @AuthenticationPrincipal(expression = "userId") Long receiverId
    ) {
        return ResponseEntity.ok(friendApplyingService.getFriendApplyingUserDtoList(receiverId));
    }

    /** 로그인 사용자가 해당 신청을 수락한다. */
    @PostMapping("/{requestId}/permission")
    public ResponseEntity<FriendDto> acceptRequest(
            @AuthenticationPrincipal(expression = "userId") Long receiverId,
            @PathVariable Long requestId
    ) {
        return ResponseEntity.ok(friendApplyingService.matchingFriendRelation(receiverId, requestId));
    }

    /** 로그인 사용자가 해당 신청을 거절한다. */
    @PostMapping("/{requestId}/rejection")
    public ResponseEntity<FriendApplyingUserDto> rejectRequest(
            @AuthenticationPrincipal(expression = "userId") Long receiverId,
            @PathVariable Long requestId
    ) {
        return ResponseEntity.ok(friendApplyingService.rejectFriendApplying(receiverId, requestId));
    }

    /** 로그인 사용자가 자신이 보낸 대기 중 신청을 취소한다. */
    @DeleteMapping("/{receiverId}")
    public ResponseEntity<Void> cancelRequest(
            @AuthenticationPrincipal(expression = "userId") Long senderId,
            @PathVariable Long receiverId
    ) {
        friendApplyingService.deleteFriendApplying(senderId, receiverId);
        return ResponseEntity.noContent().build();
    }
}
