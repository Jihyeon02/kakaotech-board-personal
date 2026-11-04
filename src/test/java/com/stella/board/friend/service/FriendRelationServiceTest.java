package com.stella.board.friend.service;

import com.stella.board.friend.FriendRelation;
import com.stella.board.friend.dto.FriendDto;
import com.stella.board.friend.dto.FriendListDto;
import com.stella.board.friend.repository.FriendRelationRepository;
import com.stella.board.user.User;
import com.stella.board.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class FriendRelationServiceTest {

    private static final Long OWNER_ID = 1L;
    private static final Long FRIEND_ID = 2L;

    private FriendRelationRepository friendRelationRepository;
    private UserRepository userRepository;
    private FriendRelationService service;

    @BeforeEach
    void setUp() {
        friendRelationRepository = mock(FriendRelationRepository.class);
        userRepository = mock(UserRepository.class);
        service = new FriendRelationService(friendRelationRepository, userRepository);
    }

    @Test
    void 친구_목록을_최신순_조회_결과와_Dto로_반환한다() {
        User owner = user(OWNER_ID, "owner", "owner.png");
        User friend = user(FRIEND_ID, "friend", "friend.png");
        FriendRelation relation = new FriendRelation(owner, friend, LocalDateTime.now());
        when(userRepository.findById(OWNER_ID)).thenReturn(Optional.of(owner));
        when(friendRelationRepository.findByOwner__idOrderByCreatedAtDesc(owner))
                .thenReturn(List.of(relation));

        FriendListDto result = service.getFriendList(OWNER_ID);

        assertThat(result.ownerId()).isEqualTo(OWNER_ID);
        assertThat(result.friends()).containsExactly(
                new FriendDto(FRIEND_ID, "friend", "friend.png")
        );
    }

    @Test
    void 친구를_삭제하면_양방향_관계를_삭제하고_친구_Dto를_반환한다() {
        User owner = user(OWNER_ID, "owner", "owner.png");
        User friend = user(FRIEND_ID, "friend", "friend.png");
        when(userRepository.findById(OWNER_ID)).thenReturn(Optional.of(owner));
        when(userRepository.findById(FRIEND_ID)).thenReturn(Optional.of(friend));
        when(friendRelationRepository
                .existsByOwner__id_User__idAndFriend__id_User__id(OWNER_ID, FRIEND_ID))
                .thenReturn(true);

        FriendDto result = service.deleteFriend(OWNER_ID, FRIEND_ID);

        assertThat(result).isEqualTo(new FriendDto(FRIEND_ID, "friend", "friend.png"));
        verify(friendRelationRepository).deleteByOwner__idAndFriend__id(owner, friend);
        verify(friendRelationRepository).deleteByOwner__idAndFriend__id(friend, owner);
    }

    @Test
    void 친구가_아니면_삭제하지_않는다() {
        User owner = user(OWNER_ID, "owner", "owner.png");
        User friend = user(FRIEND_ID, "friend", "friend.png");
        when(userRepository.findById(OWNER_ID)).thenReturn(Optional.of(owner));
        when(userRepository.findById(FRIEND_ID)).thenReturn(Optional.of(friend));
        when(friendRelationRepository
                .existsByOwner__id_User__idAndFriend__id_User__id(OWNER_ID, FRIEND_ID))
                .thenReturn(false);

        assertThatThrownBy(() -> service.deleteFriend(OWNER_ID, FRIEND_ID))
                .isInstanceOf(IllegalStateException.class)
                .hasMessage("친구 관계를 찾을 수 없습니다.");

        verify(friendRelationRepository, never()).deleteByOwner__idAndFriend__id(owner, friend);
        verify(friendRelationRepository, never()).deleteByOwner__idAndFriend__id(friend, owner);
    }

    private User user(Long id, String nickname, String profileUrl) {
        return new User(id, nickname + "@example.com", "password123", nickname, profileUrl);
    }
}
