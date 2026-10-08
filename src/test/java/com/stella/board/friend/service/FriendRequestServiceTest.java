package com.stella.board.friend.service;

import com.stella.board.friend.FriendApplying;
import com.stella.board.friend.FriendRelation;
import com.stella.board.friend.RequestStatus;
import com.stella.board.friend.dto.ReceivedFriendRequestResponse;
import com.stella.board.friend.dto.SentFriendRequestResponse;
import com.stella.board.friend.repository.FriendApplyingRepository;
import com.stella.board.friend.repository.FriendRelationRepository;
import com.stella.board.user.User;
import com.stella.board.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FriendRequestServiceTest {

    private static final Long SENDER_ID = 11L;
    private static final Long RECEIVER_ID = 22L;
    private static final Long REQUEST_ID = 101L;

    @Mock
    private UserRepository userRepository;

    @Mock
    private FriendApplyingRepository applyingRepository;

    @Mock
    private FriendRelationRepository relationRepository;

    @Captor
    private ArgumentCaptor<List<FriendRelation>> relationsCaptor;

    @InjectMocks
    private FriendRequestService friendRequestService;

    @Test
    void 친구_신청을_보내면_대기_중인_신청을_저장하고_ID를_반환한다() {
        User sender = user(SENDER_ID, "sender", "sender@test.com");
        User receiver = user(RECEIVER_ID, "receiver", "receiver@test.com");
        FriendApplying savedRequest = org.mockito.Mockito.mock(FriendApplying.class);
        when(userRepository.findById(SENDER_ID)).thenReturn(Optional.of(sender));
        when(userRepository.findById(RECEIVER_ID)).thenReturn(Optional.of(receiver));
        when(relationRepository.existsRelation(SENDER_ID, RECEIVER_ID))
                .thenReturn(false);
        when(applyingRepository.existsRequestBetween(
                SENDER_ID,
                RECEIVER_ID,
                RequestStatus.WAITING
        )).thenReturn(false);
        when(savedRequest.getId()).thenReturn(REQUEST_ID);
        when(applyingRepository.save(any(FriendApplying.class)))
                .thenReturn(savedRequest);

        Long requestId = friendRequestService.sendRequest(
                SENDER_ID,
                RECEIVER_ID
        );

        ArgumentCaptor<FriendApplying> requestCaptor =
                ArgumentCaptor.forClass(FriendApplying.class);
        verify(applyingRepository).save(requestCaptor.capture());
        assertThat(requestId).isEqualTo(REQUEST_ID);
        assertThat(requestCaptor.getValue().getSender()).isSameAs(sender);
        assertThat(requestCaptor.getValue().getReceiver()).isSameAs(receiver);
        assertThat(requestCaptor.getValue().getStatus()).isEqualTo(RequestStatus.WAITING);
    }

    @Test
    void 자기_자신에게는_친구_신청을_보낼_수_없다() {
        assertThatThrownBy(() -> friendRequestService.sendRequest(
                SENDER_ID,
                SENDER_ID
        )).isInstanceOf(IllegalArgumentException.class);

        verifyNoInteractions(userRepository, applyingRepository, relationRepository);
    }

    @Test
    void 신청자가_없으면_친구_신청을_보낼_수_없다() {
        when(userRepository.findById(SENDER_ID)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> friendRequestService.sendRequest(
                SENDER_ID,
                RECEIVER_ID
        )).isInstanceOf(NoSuchElementException.class);

        verifyNoInteractions(applyingRepository, relationRepository);
    }

    @Test
    void 수신자가_없으면_친구_신청을_보낼_수_없다() {
        when(userRepository.findById(SENDER_ID)).thenReturn(Optional.of(
                user(SENDER_ID, "sender", "sender@test.com")
        ));
        when(userRepository.findById(RECEIVER_ID)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> friendRequestService.sendRequest(
                SENDER_ID,
                RECEIVER_ID
        )).isInstanceOf(NoSuchElementException.class);

        verifyNoInteractions(applyingRepository, relationRepository);
    }

    @Test
    void 이미_친구인_사용자에게는_친구_신청을_보낼_수_없다() {
        stubUsers();
        when(relationRepository.existsRelation(SENDER_ID, RECEIVER_ID))
                .thenReturn(true);

        assertThatThrownBy(() -> friendRequestService.sendRequest(
                SENDER_ID,
                RECEIVER_ID
        )).isInstanceOf(IllegalStateException.class);

        verifyNoInteractions(applyingRepository);
    }

    @Test
    void 두_사용자_사이에_대기_중인_신청이_있으면_중복_신청할_수_없다() {
        stubUsers();
        when(relationRepository.existsRelation(SENDER_ID, RECEIVER_ID))
                .thenReturn(false);
        when(applyingRepository.existsRequestBetween(
                SENDER_ID,
                RECEIVER_ID,
                RequestStatus.WAITING
        )).thenReturn(true);

        assertThatThrownBy(() -> friendRequestService.sendRequest(
                SENDER_ID,
                RECEIVER_ID
        )).isInstanceOf(IllegalStateException.class);

        verify(applyingRepository).existsRequestBetween(
                SENDER_ID,
                RECEIVER_ID,
                RequestStatus.WAITING
        );
    }

    @Test
    void 받은_친구_신청_목록은_신청자_정보를_포함한다() {
        User sender = user(SENDER_ID, "sender", "sender@test.com");
        LocalDateTime requestedAt = LocalDateTime.of(2026, 10, 4, 10, 30);
        FriendApplying request = org.mockito.Mockito.mock(FriendApplying.class);
        when(request.getId()).thenReturn(REQUEST_ID);
        when(request.getSender()).thenReturn(sender);
        when(request.getRequestedAt()).thenReturn(requestedAt);
        when(applyingRepository.findReceivedRequests(
                RECEIVER_ID,
                RequestStatus.WAITING
        )).thenReturn(List.of(request));

        List<ReceivedFriendRequestResponse> results =
                friendRequestService.getReceivedRequests(RECEIVER_ID);

        assertThat(results).containsExactly(new ReceivedFriendRequestResponse(
                REQUEST_ID,
                SENDER_ID,
                "sender",
                requestedAt
        ));
    }

    @Test
    void 보낸_친구_신청_목록은_수신자_정보를_포함한다() {
        User receiver = user(RECEIVER_ID, "receiver", "receiver@test.com");
        LocalDateTime requestedAt = LocalDateTime.of(2026, 10, 4, 11, 30);
        FriendApplying request = org.mockito.Mockito.mock(FriendApplying.class);
        when(request.getId()).thenReturn(REQUEST_ID);
        when(request.getReceiver()).thenReturn(receiver);
        when(request.getRequestedAt()).thenReturn(requestedAt);
        when(applyingRepository.findSentRequests(
                SENDER_ID,
                RequestStatus.WAITING
        )).thenReturn(List.of(request));

        List<SentFriendRequestResponse> results =
                friendRequestService.getSentRequests(SENDER_ID);

        assertThat(results).containsExactly(new SentFriendRequestResponse(
                REQUEST_ID,
                RECEIVER_ID,
                "receiver",
                requestedAt
        ));
    }

    @Test
    void 친구_신청을_수락하면_양방향_친구_관계가_저장된다() {
        User sender = user(SENDER_ID, "sender", "sender@test.com");
        User receiver = user(RECEIVER_ID, "receiver", "receiver@test.com");
        FriendApplying request = FriendApplying.create(sender, receiver);
        when(applyingRepository.findByIdAndReceiverIdForUpdate(
                REQUEST_ID,
                RECEIVER_ID
        )).thenReturn(Optional.of(request));
        when(relationRepository.existsRelation(SENDER_ID, RECEIVER_ID))
                .thenReturn(false);

        Long affectedUserId = friendRequestService.acceptRequest(
                RECEIVER_ID,
                REQUEST_ID
        );

        verify(relationRepository).saveAll(relationsCaptor.capture());
        List<FriendRelation> savedRelations = relationsCaptor.getValue();

        assertThat(affectedUserId).isEqualTo(SENDER_ID);
        assertThat(request.getStatus()).isEqualTo(RequestStatus.ACCEPTED);
        assertThat(savedRelations).hasSize(2);
        assertThat(savedRelations)
                .anySatisfy(relation -> {
                    assertThat(relation.getOwner()).isSameAs(sender);
                    assertThat(relation.getFriend()).isSameAs(receiver);
                })
                .anySatisfy(relation -> {
                    assertThat(relation.getOwner()).isSameAs(receiver);
                    assertThat(relation.getFriend()).isSameAs(sender);
                });
        assertThat(savedRelations.get(0).getCreatedAt())
                .isEqualTo(savedRelations.get(1).getCreatedAt());
    }

    @Test
    void 수신자가_아닌_사용자는_친구_신청을_수락할_수_없다() {
        when(applyingRepository.findByIdAndReceiverIdForUpdate(
                REQUEST_ID,
                SENDER_ID
        )).thenReturn(Optional.empty());

        assertThatThrownBy(() -> friendRequestService.acceptRequest(
                SENDER_ID,
                REQUEST_ID
        )).isInstanceOf(NoSuchElementException.class);

        verifyNoInteractions(relationRepository);
    }

    @Test
    void 이미_친구_관계가_있는_신청은_수락할_수_없다() {
        FriendApplying request = FriendApplying.create(
                user(SENDER_ID, "sender", "sender@test.com"),
                user(RECEIVER_ID, "receiver", "receiver@test.com")
        );
        when(applyingRepository.findByIdAndReceiverIdForUpdate(
                REQUEST_ID,
                RECEIVER_ID
        )).thenReturn(Optional.of(request));
        when(relationRepository.existsRelation(SENDER_ID, RECEIVER_ID))
                .thenReturn(true);

        assertThatThrownBy(() -> friendRequestService.acceptRequest(
                RECEIVER_ID,
                REQUEST_ID
        )).isInstanceOf(IllegalStateException.class);

        verify(relationRepository).existsRelation(SENDER_ID, RECEIVER_ID);
        verify(relationRepository, org.mockito.Mockito.never()).saveAll(any());
    }

    @Test
    void 친구_신청을_거절하면_거절_상태가_되고_관계는_생기지_않는다() {
        FriendApplying request = FriendApplying.create(
                user(SENDER_ID, "sender", "sender@test.com"),
                user(RECEIVER_ID, "receiver", "receiver@test.com")
        );
        when(applyingRepository.findByIdAndReceiverIdForUpdate(
                REQUEST_ID,
                RECEIVER_ID
        )).thenReturn(Optional.of(request));

        friendRequestService.rejectRequest(RECEIVER_ID, REQUEST_ID);

        assertThat(request.getStatus()).isEqualTo(RequestStatus.REJECTED);
        verifyNoInteractions(relationRepository);
    }

    @Test
    void 존재하지_않거나_다른_사용자에게_온_신청은_거절할_수_없다() {
        when(applyingRepository.findByIdAndReceiverIdForUpdate(
                REQUEST_ID,
                RECEIVER_ID
        )).thenReturn(Optional.empty());

        assertThatThrownBy(() -> friendRequestService.rejectRequest(
                RECEIVER_ID,
                REQUEST_ID
        )).isInstanceOf(NoSuchElementException.class);

        verifyNoInteractions(relationRepository);
    }

    private void stubUsers() {
        when(userRepository.findById(SENDER_ID)).thenReturn(Optional.of(
                user(SENDER_ID, "sender", "sender@test.com")
        ));
        when(userRepository.findById(RECEIVER_ID)).thenReturn(Optional.of(
                user(RECEIVER_ID, "receiver", "receiver@test.com")
        ));
    }

    private static User user(Long id, String nickname, String email) {
        return new User(id, email, "password123", nickname, null);
    }
}
