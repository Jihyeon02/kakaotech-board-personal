package com.stella.board.friend.dto;

import java.util.List;

public record FriendApplyingListDto(Long receivedUserId,List<FriendApplyingUserDto> friendApplyingUserDto) {
}
