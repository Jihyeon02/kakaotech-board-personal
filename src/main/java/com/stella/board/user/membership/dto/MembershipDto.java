package com.stella.board.user.membership.dto;

import com.stella.board.user.User;

public record MembershipDto(Long userId, String email, String nickname, String profile_imageUrl) {
    public static MembershipDto of(User user) {
        return new MembershipDto(user.getUser_id(), user.getEmail(), user.getNickname(), user.getProfile_imageUrl());
    }

}
