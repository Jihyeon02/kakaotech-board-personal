package com.stella.board.friend.service;

import com.stella.board.friend.FriendRelation;
import com.stella.board.friend.dto.FriendDto;
import com.stella.board.friend.dto.FriendListDto;
import com.stella.board.friend.repository.FriendRelationRepository;
import com.stella.board.user.User;
import com.stella.board.user.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class FriendRelationService {

    private final FriendRelationRepository friendRelationRepository;
    private final UserRepository userRepository;

    public FriendRelationService(
            FriendRelationRepository friendRelationRepository,
            UserRepository userRepository
    ) {
        this.friendRelationRepository = friendRelationRepository;
        this.userRepository = userRepository;
    }

    // 사용자의 친구 관계를 조회해 응답용 DTO로 변환한다.
    @Transactional(readOnly = true)
    public FriendListDto getFriendList(Long ownerId) {
        User owner = findUser(ownerId, "사용자를 찾을 수 없습니다.");

        List<FriendDto> friends = friendRelationRepository
                .findByOwner__idOrderByCreatedAtDesc(owner)
                .stream()
                .map(relation -> toFriendDto(relation.getFriend_id()))
                .toList();

        return new FriendListDto(ownerId, friends);
    }

    // 친구 관계를 양방향으로 삭제한다.
    @Transactional
    public FriendDto deleteFriend(Long ownerId, Long friendUserId) {
        User owner = findUser(ownerId, "사용자를 찾을 수 없습니다.");
        User friend = findUser(friendUserId, "친구 사용자를 찾을 수 없습니다.");

        boolean isFriend = friendRelationRepository
                .existsByOwner__id_User__idAndFriend__id_User__id(ownerId, friendUserId);
        if (!isFriend) {
            throw new IllegalStateException("친구 관계를 찾을 수 없습니다.");
        }

        friendRelationRepository.deleteByOwner__idAndFriend__id(owner, friend);
        friendRelationRepository.deleteByOwner__idAndFriend__id(friend, owner);

        return toFriendDto(friend);
    }

    private FriendDto toFriendDto(User friend) {
        return new FriendDto(
                friend.getUser_id(),
                friend.getNickname(),
                friend.getProfile_imageUrl()
        );
    }

    private User findUser(Long userId, String notFoundMessage) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException(notFoundMessage));
    }
}
