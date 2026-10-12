package com.stella.board.friend.controller;

import com.stella.board.friend.dto.FriendApplyingUserDto;
import com.stella.board.friend.service.FriendApplyingService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/friend-applying")
@RequiredArgsConstructor
public class FriendApplyingController {

    private final FriendApplyingService friendApplyingService;

    /** 친구 신청 */
    @PostMapping
    public ResponseEntity<FriendApplyingUserDto> sendRequest(
            @AuthenticationPrincipal(expression = "userId") Long loginUserId,
            @Valid @RequestBody Long friendApplyingId
            ) {


    }

    /** 친구 신청 목록 조회**/
    @GetMapping
    public ResponseEntity<List<FriendApplyingUserDto>> getFriendApplyingUserDtoList(
            @AuthenticationPrincipal(expression = "userId") Long loginUserId,
            @Valid @RequestBody Long friendApplyingId
            ) {

    }

    /** 친구 신청 수락 */
    @PostMapping("/{requestId}/permission")
    public ResponseEntity<FriendApplyingUserDto> acceptRequest(
            @AuthenticationPrincipal(expression = "userId") Long loginUserId,
            @PathVariable Long requestId
            ) {
    }

    /** 친구 신청 거절 */
    @PostMapping("/{requestId}/rejection")
    public ResponseEntity<FriendApplyingUserDto> rejectRequest(
            @AuthenticationPrincipal(expression = "userId") Long loginUserId,
            @PathVariable Long requestId
            ) {
    }
