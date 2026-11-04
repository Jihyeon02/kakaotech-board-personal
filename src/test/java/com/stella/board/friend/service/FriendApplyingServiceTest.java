package com.stella.board.friend.service;

import com.stella.board.friend.FriendApplying;
import com.stella.board.friend.FriendRelation;
import com.stella.board.friend.RequestStatus;
import com.stella.board.friend.dto.FriendApplyingUserDto;
import com.stella.board.friend.repository.FriendApplyingRepository;
import com.stella.board.friend.repository.FriendRelationRepository;
import com.stella.board.user.User;
import com.stella.board.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class FriendApplyingServiceTest {

    private static final Long SENDER_ID = 1L;
    private static final Long RECEIVER_ID = 2L;
    private static final Long REQUEST_ID = 10L;

    private FriendApplyingRepository friendApplyingRepository;
    private FriendRelationRepository friendRelationRepository;
    private UserRepository userRepository;
    private FriendApplyingService service;

    @BeforeEach
    void setUp() {
        friendApplyingRepository = mock(FriendApplyingRepository.class);
        friendRelationRepository = mock(FriendRelationRepository.class);
        userRepository = mock(UserRepository.class);
        service = new FriendApplyingService(
                friendApplyingRepository,
                friendRelationRepository,
                userRepository
        );
    }

    @Test
    void 친구_신청을_저장하고_대기_상태로_만든다() {
        User sender = user(SENDER_ID, "sender", "sender.png");
        User receiver = user(RECEIVER_ID, "receiver", "receiver.png");
        givenUsers(sender, receiver);
        when(friendRelationRepository
                .existsByOwner__id_User__idAndFriend__id_User__id(SENDER_ID, RECEIVER_ID))
                .thenReturn(false);
        when(friendApplyingRepository.existsBySenderAndReceiverAndStatus(
                sender, receiver, RequestStatus.WAITING
        )).thenReturn(false);
        when(friendApplyingRepository.existsBySenderAndReceiverAndStatus(
                receiver, sender, RequestStatus.WAITING
        )).thenReturn(false);
        when(friendApplyingRepository.save(any(FriendApplying.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        FriendApplying saved = service.postFriendApplying(SENDER_ID, RECEIVER_ID);

        assertThat(saved.getSender()).isSameAs(sender);
        assertThat(saved.getReceiver()).isSameAs(receiver);
        assertThat(saved.getRequestedAt()).isNotNull();
        assertThat(saved.getStatus()).isEqualTo(RequestStatus.WAITING);
        verify(friendApplyingRepository).save(saved);
    }

    @Test
    void 자기_자신에게는_신청할_수_없다() {
        assertThatThrownBy(() -> service.postFriendApplying(SENDER_ID, SENDER_ID))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("자기 자신에게 신청할 수 없습니다.");

        verifyNoInteractions(userRepository, friendRelationRepository, friendApplyingRepository);
    }

    @Test
    void 이미_친구인_사용자에게는_신청할_수_없다() {
        User sender = user(SENDER_ID, "sender", "sender.png");
        User receiver = user(RECEIVER_ID, "receiver", "receiver.png");
        givenUsers(sender, receiver);
        when(friendRelationRepository
                .existsByOwner__id_User__idAndFriend__id_User__id(SENDER_ID, RECEIVER_ID))
                .thenReturn(true);

        assertThatThrownBy(() -> service.postFriendApplying(SENDER_ID, RECEIVER_ID))
                .isInstanceOf(IllegalStateException.class)
                .hasMessage("이미 친구 관계입니다.");

        verifyNoInteractions(friendApplyingRepository);
    }

    @Test
    void 상대가_이미_보낸_대기_신청이_있어도_중복_신청을_막는다() {
        User sender = user(SENDER_ID, "sender", "sender.png");
        User receiver = user(RECEIVER_ID, "receiver", "receiver.png");
        givenUsers(sender, receiver);
        when(friendRelationRepository
                .existsByOwner__id_User__idAndFriend__id_User__id(SENDER_ID, RECEIVER_ID))
                .thenReturn(false);
        when(friendApplyingRepository.existsBySenderAndReceiverAndStatus(
                sender, receiver, RequestStatus.WAITING
        )).thenReturn(false);
        when(friendApplyingRepository.existsBySenderAndReceiverAndStatus(
                receiver, sender, RequestStatus.WAITING
        )).thenReturn(true);

        assertThatThrownBy(() -> service.postFriendApplying(SENDER_ID, RECEIVER_ID))
                .isInstanceOf(IllegalStateException.class)
                .hasMessage("이미 대기 중인 신청이 있습니다.");

        verify(friendApplyingRepository, never()).save(any(FriendApplying.class));
    }

    @Test
    void 같은_방향으로_대기_중인_신청이_있어도_중복_신청을_막는다() {
        User sender = user(SENDER_ID, "sender", "sender.png");
        User receiver = user(RECEIVER_ID, "receiver", "receiver.png");
        givenUsers(sender, receiver);
        when(friendRelationRepository
                .existsByOwner__id_User__idAndFriend__id_User__id(SENDER_ID, RECEIVER_ID))
                .thenReturn(false);
        when(friendApplyingRepository.existsBySenderAndReceiverAndStatus(
                sender, receiver, RequestStatus.WAITING
        )).thenReturn(true);

        assertThatThrownBy(() -> service.postFriendApplying(SENDER_ID, RECEIVER_ID))
                .isInstanceOf(IllegalStateException.class)
                .hasMessage("이미 대기 중인 신청이 있습니다.");

        verify(friendApplyingRepository, never()).save(any(FriendApplying.class));
    }

    @Test
    void 발신자가_자신이_보낸_대기_신청을_취소한다() {
        User sender = user(SENDER_ID, "sender", "sender.png");
        User receiver = user(RECEIVER_ID, "receiver", "receiver.png");
        FriendApplying request = new FriendApplying(sender, receiver, LocalDateTime.now());
        givenUsers(sender, receiver);
        when(friendApplyingRepository.findBySenderAndReceiverAndStatus(
                sender, receiver, RequestStatus.WAITING
        )).thenReturn(Optional.of(request));

        FriendApplying deleted = service.deleteFriendApplying(SENDER_ID, RECEIVER_ID);

        assertThat(deleted).isSameAs(request);
        verify(friendApplyingRepository).delete(request);
    }

    @Test
    void 받은_신청을_수락하면_상태를_변경하고_양방향_친구_관계를_저장한다() {
        User sender = user(SENDER_ID, "sender", "sender.png");
        User receiver = user(RECEIVER_ID, "receiver", "receiver.png");
        FriendApplying request = new FriendApplying(sender, receiver, LocalDateTime.now());
        when(userRepository.findById(RECEIVER_ID)).thenReturn(Optional.of(receiver));
        when(friendApplyingRepository.findByIdAndReceiver(REQUEST_ID, receiver))
                .thenReturn(Optional.of(request));
        when(friendRelationRepository
                .existsByOwner__id_User__idAndFriend__id_User__id(SENDER_ID, RECEIVER_ID))
                .thenReturn(false);

        FriendApplyingUserDto accepted = service.matchingFriendRelation(RECEIVER_ID, REQUEST_ID);

        assertThat(request.getStatus()).isEqualTo(RequestStatus.ACCEPTED);
        assertThat(accepted.senderId()).isEqualTo(SENDER_ID);
        assertThat(accepted.senderNickname()).isEqualTo("sender");
        assertThat(accepted.status()).isEqualTo(RequestStatus.ACCEPTED);
        verify(friendRelationRepository).saveAll(argThat(relations -> {
            List<FriendRelation> rows = new ArrayList<>();
            relations.forEach(rows::add);
            return rows.size() == 2
                    && rows.get(0).getOwner_id() == sender
                    && rows.get(0).getFriend_id() == receiver
                    && rows.get(1).getOwner_id() == receiver
                    && rows.get(1).getFriend_id() == sender;
        }));
    }

    @Test
    void 받은_신청을_거절하면_거절_상태와_신청자_정보를_반환한다() {
        User sender = user(SENDER_ID, "sender", "sender.png");
        User receiver = user(RECEIVER_ID, "receiver", "receiver.png");
        FriendApplying request = new FriendApplying(sender, receiver, LocalDateTime.now());
        when(userRepository.findById(RECEIVER_ID)).thenReturn(Optional.of(receiver));
        when(friendApplyingRepository.findByIdAndReceiver(REQUEST_ID, receiver))
                .thenReturn(Optional.of(request));

        FriendApplyingUserDto rejected = service.rejectFriendApplying(RECEIVER_ID, REQUEST_ID);

        assertThat(request.getStatus()).isEqualTo(RequestStatus.REJECTED);
        assertThat(rejected.senderId()).isEqualTo(SENDER_ID);
        assertThat(rejected.status()).isEqualTo(RequestStatus.REJECTED);
    }

    @Test
    void 내게_온_대기_신청을_신청자_Dto로_변환한다() {
        User sender = user(SENDER_ID, "sender", "sender.png");
        User receiver = user(RECEIVER_ID, "receiver", "receiver.png");
        FriendApplying request = new FriendApplying(sender, receiver, LocalDateTime.now());
        when(userRepository.findById(RECEIVER_ID)).thenReturn(Optional.of(receiver));
        when(friendApplyingRepository.findByReceiverAndStatusOrderByRequestedAtDesc(
                receiver, RequestStatus.WAITING
        )).thenReturn(List.of(request));

        List<FriendApplyingUserDto> requests = service.getFriendApplyingUserDtoList(RECEIVER_ID);

        assertThat(requests).hasSize(1);
        assertThat(requests.getFirst().senderId()).isEqualTo(SENDER_ID);
        assertThat(requests.getFirst().senderNickname()).isEqualTo("sender");
        assertThat(requests.getFirst().senderProfileUrl()).isEqualTo("sender.png");
        assertThat(requests.getFirst().status()).isEqualTo(RequestStatus.WAITING);
    }

    @Test
    void 존재하지_않거나_다른_사용자가_받은_신청은_수락할_수_없다() {
        User receiver = user(RECEIVER_ID, "receiver", "receiver.png");
        when(userRepository.findById(RECEIVER_ID)).thenReturn(Optional.of(receiver));
        when(friendApplyingRepository.findByIdAndReceiver(REQUEST_ID, receiver))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.matchingFriendRelation(RECEIVER_ID, REQUEST_ID))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("친구 신청을 찾을 수 없습니다.");

        verifyNoInteractions(friendRelationRepository);
    }

    private void givenUsers(User sender, User receiver) {
        when(userRepository.findById(SENDER_ID)).thenReturn(Optional.of(sender));
        when(userRepository.findById(RECEIVER_ID)).thenReturn(Optional.of(receiver));
    }

    private User user(Long id, String nickname, String profileUrl) {
        return new User(id, nickname + "@example.com", "password123", nickname, profileUrl);
    }
}
