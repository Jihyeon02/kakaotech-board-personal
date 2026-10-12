package com.stella.board.friend.dto;

import java.util.List;

public record FriendListDto(Long owner_id, List<FriendApplyingUserDto> friendApplyingUserDtoList) {
}
