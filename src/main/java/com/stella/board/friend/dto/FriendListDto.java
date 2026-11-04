package com.stella.board.friend.dto;

import java.util.List;

public record FriendListDto(Long ownerId, List<FriendDto> friends) {
}
