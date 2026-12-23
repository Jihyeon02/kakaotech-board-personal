package com.stella.board.friend.service;

import com.stella.board.friend.dto.FriendDto;
import com.stella.board.friend.dto.FriendListDto;
import com.stella.board.friend.exception.FriendRelationNotFoundException;
import com.stella.board.friend.repository.FriendRelationRepository;
import com.stella.board.user.User;
import com.stella.board.user.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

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

    // (자신도, 타인도 가능)사용자의 친구 관계를 조회해 응답용 DTO로 변환한다.
    @Transactional(readOnly = true)
    public FriendListDto getFriendList(Long ownerId) {
        User owner = findUser(ownerId, "사용자를 찾을 수 없습니다.");

        List<FriendDto> friends = friendRelationRepository
                .findByOwnerOrderByCreatedAtDesc(owner)
                .stream()
                .map(relation -> toFriendDto(relation.getFriend()))
                .toList();

        return new FriendListDto(ownerId, friends);
    }

    // 친구 관계를 양방향으로 삭제한다.
    @Transactional
    public FriendDto deleteFriend(Long ownerId, Long friendUserId) {
        User owner = findUser(ownerId, "사용자를 찾을 수 없습니다.");
        User friend = findUser(friendUserId, "친구 사용자를 찾을 수 없습니다.");

        boolean isFriend = friendRelationRepository
                .existsByOwnerAndFriend(owner, friend);
        if (!isFriend) {
            // 전용 예외로 구분해 글로벌 핸들러에서 404 응답으로 처리한다.
            throw new FriendRelationNotFoundException(friend.getNickname());
        }

        friendRelationRepository.deleteByOwnerAndFriend(owner, friend);
        friendRelationRepository.deleteByOwnerAndFriend(friend, owner);

        return toFriendDto(friend);
    }

    // 나의 친구인지 확인을 원하는 사용자 단건 검색용
    @Transactional
    public FriendDto IsMyFriend(Long ownerId, String friendNickName) {
        User owner = findUser(ownerId, "사용자를 찾을 수 없습니다.");
        Optional<Long> friendId = friendRelationRepository
                .findFriendIdByOwnerAndFriendNickname(owner, friendNickName);
        User friend = findUser(friendId.orElse(null), "해당 사용자를 찾을 수 없습니다.");

        boolean isFriend = friendRelationRepository.existsByOwnerAndFriend(owner, friend);
        if (!isFriend) {
            throw new IllegalStateException("친구 관계를 찾을 수 없습니다.");
        }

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
