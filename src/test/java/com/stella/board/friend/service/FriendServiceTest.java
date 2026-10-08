package com.stella.board.friend.service;

import com.stella.board.friend.FriendRelation;
import com.stella.board.friend.dto.FriendResponse;
import com.stella.board.friend.repository.FriendRelationRepository;
import com.stella.board.user.User;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.List;
import java.util.NoSuchElementException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FriendServiceTest {

    private static final Long OWNER_ID = 11L;
    private static final Long FRIEND_ID = 22L;

    @Mock
    private FriendRelationRepository friendRelationRepository;

    @InjectMocks
    private FriendService friendService;

    @Test
    void 친구_목록은_친구_프로필과_관계_생성_시각을_반환한다() {
        User owner = user(OWNER_ID, "owner", "owner@test.com", null);
        User friend = user(
                FRIEND_ID,
                "friend",
                "friend@test.com",
                "https://example.com/profile.png"
        );
        LocalDateTime createdAt = LocalDateTime.of(2026, 10, 4, 12, 0);
        FriendRelation relation = FriendRelation.create(
                owner,
                friend,
                createdAt
        );
        when(friendRelationRepository.findAllWithFriendByOwnerId(OWNER_ID))
                .thenReturn(List.of(relation));

        List<FriendResponse> results = friendService.getFriendList(OWNER_ID);

        assertThat(results).containsExactly(new FriendResponse(
                FRIEND_ID,
                "friend",
                "https://example.com/profile.png",
                createdAt
        ));
    }

    @Test
    void 친구가_없으면_빈_목록을_반환한다() {
        when(friendRelationRepository.findAllWithFriendByOwnerId(OWNER_ID))
                .thenReturn(List.of());

        assertThat(friendService.getFriendList(OWNER_ID)).isEmpty();
    }

    @Test
    void 친구를_삭제하면_양쪽_목록의_관계를_모두_삭제한다() {
        when(friendRelationRepository.deleteBothDirections(OWNER_ID, FRIEND_ID))
                .thenReturn(2);

        friendService.deleteFriend(OWNER_ID, FRIEND_ID);

        verify(friendRelationRepository).deleteBothDirections(OWNER_ID, FRIEND_ID);
    }

    @Test
    void 관계가_없는_사용자는_친구_목록에서_삭제할_수_없다() {
        when(friendRelationRepository.deleteBothDirections(OWNER_ID, FRIEND_ID))
                .thenReturn(0);

        assertThatThrownBy(() -> friendService.deleteFriend(OWNER_ID, FRIEND_ID))
                .isInstanceOf(NoSuchElementException.class);
    }

    @Test
    void 자기_자신을_친구_목록에서_삭제할_수_없다() {
        assertThatThrownBy(() -> friendService.deleteFriend(OWNER_ID, OWNER_ID))
                .isInstanceOf(IllegalArgumentException.class);

        verifyNoInteractions(friendRelationRepository);
    }

    private static User user(
            Long id,
            String nickname,
            String email,
            String profileImageUrl
    ) {
        return new User(id, email, "password123", nickname, profileImageUrl);
    }
}
