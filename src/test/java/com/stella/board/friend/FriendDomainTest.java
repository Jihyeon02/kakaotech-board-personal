package com.stella.board.friend;

import com.stella.board.user.User;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class FriendDomainTest {

    private final User sender = user(1L, "sender", "sender@test.com");
    private final User receiver = user(2L, "receiver", "receiver@test.com");

    @Test
    void 친구_신청은_Waiting_상태로_생성되고_수신자를_판별한다() {
        FriendApplying request = FriendApplying.create(sender, receiver);

        assertThat(request.getStatus()).isEqualTo(RequestStatus.WAITING);
        assertThat(request.getRequestedAt()).isNotNull();
        assertThat(request.isReceiver(2L)).isTrue();
        assertThat(request.isReceiver(1L)).isFalse();
    }

    @Test
    void 대기_중인_친구_신청은_수락할_수_있다() {
        FriendApplying request = FriendApplying.create(sender, receiver);

        request.accept();

        assertThat(request.getStatus()).isEqualTo(RequestStatus.ACCEPTED);
    }

    @Test
    void 대기_중인_친구_신청은_거절할_수_있다() {
        FriendApplying request = FriendApplying.create(sender, receiver);

        request.reject();

        assertThat(request.getStatus()).isEqualTo(RequestStatus.REJECTED);
    }

    @Test
    void 이미_처리한_친구_신청은_다시_처리할_수_없다() {
        FriendApplying request = FriendApplying.create(sender, receiver);
        request.accept();

        assertThatThrownBy(request::reject)
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void 친구_관계는_서로_다른_사용자끼리만_생성할_수_있다() {
        LocalDateTime createdAt = LocalDateTime.now();

        FriendRelation relation = FriendRelation.create(
                sender,
                receiver,
                createdAt
        );

        assertThat(relation.getOwner()).isSameAs(sender);
        assertThat(relation.getFriend()).isSameAs(receiver);
        assertThat(relation.getCreatedAt()).isEqualTo(createdAt);
        assertThatThrownBy(() -> FriendRelation.create(
                sender,
                sender,
                createdAt
        )).isInstanceOf(IllegalArgumentException.class);
    }

    private static User user(Long id, String nickname, String email) {
        return new User(
                id,
                email,
                "password123",
                nickname,
                null
        );
    }
}
