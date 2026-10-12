package com.stella.board.friend.controller;

import com.stella.board.friend.dto.FriendDto;
import com.stella.board.friend.dto.FriendListDto;
import com.stella.board.friend.service.FriendRelationService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/friend-relation")
@RequiredArgsConstructor
public class FriendRelationController {

    private final FriendRelationService friendRelationService;

    /** 내 친구 목록 조회*/
    @GetMapping
    public ResponseEntity<FriendListDto> getFriendList(
            @AuthenticationPrincipal(expression = "userId") Long loginUserId
    ) {
    }

    /** 친구 삭제 */
    @DeleteMapping("/{friendUserId}")
    public ResponseEntity<FriendDto> deleteFriend(
            @AuthenticationPrincipal(expression = "userId") Long loginUserId,
            @PathVariable Long friendUserId
    ){
}
