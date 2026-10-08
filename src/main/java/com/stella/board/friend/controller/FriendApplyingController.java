package com.stella.board.friend.controller;

import com.stella.board.friend.dto.FriendRequestCreateRequest;
import com.stella.board.friend.dto.ReceivedFriendRequestResponse;
import com.stella.board.friend.service.FriendApplyingService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.net.URI;
import java.util.List;

@RestController
@RequestMapping("/friend-applying")
@RequiredArgsConstructor
public class FriendApplyingController {

    private final FriendApplyingService friendApplyingService;

    /** 친구 신청 */
    @PostMapping
    public ResponseEntity<Void> sendRequest(
            @AuthenticationPrincipal(expression = "userId") Long loginUserId,
            @Valid @RequestBody FriendRequestCreateRequest request
    ){
    }


    /** 친구 신청 수락 */
    @PostMapping("/{requestId}/permission")
    public ResponseEntity<Void> acceptRequest(
            @AuthenticationPrincipal(expression = "userId") Long loginUserId,
            @PathVariable Long requestId
    ) {
    }

    /** 친구 신청 거절 */
    @PostMapping("/{requestId}/rejection")
    public ResponseEntity<Void> rejectRequest(
            @AuthenticationPrincipal(expression = "userId") Long loginUserId,
            @PathVariable Long requestId
    ) {
    }
}
