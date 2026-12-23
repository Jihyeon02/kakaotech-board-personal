package com.stella.board.friend.controller;

import com.stella.board.friend.dto.FriendDto;
import com.stella.board.friend.dto.FriendListDto;
import com.stella.board.friend.service.FriendRelationService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/friend-relation")
public class FriendRelationController {

    private final FriendRelationService friendRelationService;

    public FriendRelationController(FriendRelationService friendRelationService) {
        this.friendRelationService = friendRelationService;
    }

    /** 로그인 사용자의 친구 목록을 조회한다. */
    @GetMapping
    public ResponseEntity<FriendListDto> getFriendList(
            @AuthenticationPrincipal(expression = "userId") Long ownerId
    ) {
        return ResponseEntity.ok(friendRelationService.getFriendList(ownerId));
    }

    /** 로그인 사용자가 지정한 친구를 삭제한다. */
    @DeleteMapping("/{friendUserId}")
    public ResponseEntity<FriendDto> deleteFriend(
            @AuthenticationPrincipal(expression = "userId") Long ownerId,
            @PathVariable Long friendUserId
    ) {
        return ResponseEntity.ok(friendRelationService.deleteFriend(ownerId, friendUserId));
    }

    @GetMapping("/{friendNickName}")
    public ResponseEntity<FriendDto> getFriendOne(
            @AuthenticationPrincipal(expression = "userId") Long ownerId,
            @PathVariable String friendNickName
    ){
        return ResponseEntity.ok(friendRelationService.IsMyFriend(ownerId, friendNickName));
    }
}
