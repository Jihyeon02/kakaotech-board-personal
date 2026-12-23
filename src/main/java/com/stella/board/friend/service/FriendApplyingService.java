package com.stella.board.friend.service;

import com.stella.board.friend.FriendApplying;
import com.stella.board.friend.FriendRelation;
import com.stella.board.friend.RequestStatus;
import com.stella.board.friend.dto.FriendApplyingUserDto;
import com.stella.board.friend.dto.FriendDto;
import com.stella.board.friend.repository.FriendApplyingRepository;
import com.stella.board.friend.repository.FriendRelationRepository;
import com.stella.board.user.User;
import com.stella.board.user.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

// 친구 신청의 생성, 조회, 수락, 거절 및 취소 흐름을 조율한다.
@Service
public class FriendApplyingService {

    private final FriendApplyingRepository friendApplyingRepository;
    private final FriendRelationRepository friendRelationRepository;
    private final UserRepository userRepository;

    public FriendApplyingService(
            FriendApplyingRepository friendApplyingRepository,
            FriendRelationRepository friendRelationRepository,
            UserRepository userRepository
    ) {
        this.friendApplyingRepository = friendApplyingRepository;
        this.friendRelationRepository = friendRelationRepository;
        this.userRepository = userRepository;
    }

    // 로그인 사용자가 receiver에게 대기 중인 친구 신청을 보낸다.
    @Transactional
    public FriendApplying postFriendApplying(Long senderId, Long receiverId) {
        if (senderId.equals(receiverId)) {
            throw new IllegalArgumentException("자기 자신에게 신청할 수 없습니다.");
        }

        User sender = findUser(senderId, "신청자를 찾을 수 없습니다.");
        User receiver = findUser(receiverId, "상대 사용자를 찾을 수 없습니다.");

        // 수락 시 양방향 관계 행을 저장하므로 sender -> receiver 방향으로 확인한다.
        boolean alreadyFriends = friendRelationRepository
                .existsByOwnerAndFriend(sender, receiver);
        if (alreadyFriends) {
            throw new IllegalStateException("이미 친구 관계입니다.");
        }

        // 같은 방향 또는 반대 방향으로 이미 대기 중인 신청이 있으면 중복 신청을 막는다.
        boolean requestExists = friendApplyingRepository
                .existsBySenderAndReceiverAndStatus(sender, receiver, RequestStatus.WAITING)
                || friendApplyingRepository
                .existsBySenderAndReceiverAndStatus(receiver, sender, RequestStatus.WAITING);
        if (requestExists) {
            throw new IllegalStateException("이미 대기 중인 신청이 있습니다.");
        }

        FriendApplying request = new FriendApplying(sender, receiver, LocalDateTime.now());
        return friendApplyingRepository.save(request);
    }

    // 발신자가 자신이 보낸 대기 중 신청을 취소한다.
    @Transactional
    public FriendApplying deleteFriendApplying(Long senderId, Long receiverId) {
        // 보낸 사용자와 받은 사용자가 존재하는 사용자인지 검증
        User sender = findUser(senderId, "신청자를 찾을 수 없습니다.");
        User receiver = findUser(receiverId, "상대 사용자를 찾을 수 없습니다.");

        // 친구신청레포에 있는 메소드를 통해 친구신청 대기 중인 건을 찾고 없다면 예외처리
        FriendApplying request = friendApplyingRepository
                .findBySenderAndReceiverAndStatus(sender, receiver, RequestStatus.WAITING)
                .orElseThrow(() -> new IllegalStateException("취소할 대기 중인 신청이 없습니다."));

        // 친구 신청 건 제거 -> hard delete 해도 됨
        friendApplyingRepository.delete(request);
        return request;
    }

    // 수신자가 신청을 수락하고 친구 관계를 양방향으로 저장한다.
    @Transactional
    public FriendDto matchingFriendRelation(Long receiverId, Long requestId) {
        // 신청 받은 유저와 친구 신청 건 존재하는 지 찾기
        User receiver = findUser(receiverId, "신청을 받은 사용자를 찾을 수 없습니다.");
        FriendApplying request = findWaitingRequest(requestId, receiver);
        User sender = request.getSender();

        // 이미 친구인지 친구 관계 레포의 검색 메소드를 사용해서 검증
        boolean alreadyFriends = friendRelationRepository
                .existsByOwnerAndFriend(sender, receiver);
        if (alreadyFriends) {
            throw new IllegalStateException("이미 친구 관계입니다.");
        }
        // 아니라면 친구 상태 wating-> 수락으로 변경
        request.accept();
        LocalDateTime createdAt = LocalDateTime.now(); // 친구가 이루어진 시점 기록
        friendRelationRepository.saveAll(List.of(
                new FriendRelation(sender, receiver, createdAt),
                new FriendRelation(receiver, sender, createdAt)
        ));// 양방향으로 Repo에 DB에 두 행 저장하는 쿼리 발생

        // 신청을 보낸 사람 정보를 친구 DTO로 반환한다
        return new FriendDto(
                sender.getUser_id(),
                sender.getNickname(),
                sender.getProfile_imageUrl()
        );
    }

    // 현재 사용자에게 들어온 대기 중 신청을 최신순으로 조회한다.
    @Transactional(readOnly = true)
    public List<FriendApplyingUserDto> getFriendApplyingUserDtoList(Long receiverId) {
        User receiver = findUser(receiverId, "신청을 받은 사용자를 찾을 수 없습니다.");

        return friendApplyingRepository
                .findByReceiverAndStatusOrderByRequestedAtDesc(receiver, RequestStatus.WAITING)
                .stream()
                .map(this::toApplyingUserDto)
                .toList();
    }

    // 수신자가 신청을 거절한다. 거절 상태를 보관해 이후 중복 처리되지 않게 한다.
    @Transactional
    public FriendApplyingUserDto rejectFriendApplying(Long receiverId, Long requestId) {
        User receiver = findUser(receiverId, "신청을 받은 사용자를 찾을 수 없습니다.");
        FriendApplying request = findWaitingRequest(requestId, receiver);

        request.reject();
        return toApplyingUserDto(request);
    }

    // 친구신청 중 검색하는 기능
    private FriendApplying findWaitingRequest(Long requestId, User receiver) {
        FriendApplying request = friendApplyingRepository
                .findByIdAndReceiver(requestId, receiver)
                .orElseThrow(() -> new IllegalArgumentException("친구 신청을 찾을 수 없습니다."));

        if (request.getStatus() != RequestStatus.WAITING) {
            throw new IllegalStateException("대기 중인 신청만 처리할 수 있습니다.");
        }
        return request;
    }

    // 친구 신청 보낼 때 사용하는 용도의 DTO로 재정의
    private FriendApplyingUserDto toApplyingUserDto(FriendApplying request) {
        User sender = request.getSender();
        return new FriendApplyingUserDto(
                request.getId(),
                sender.getUser_id(),
                sender.getNickname(),
                sender.getProfile_imageUrl(),
                request.getRequestedAt(),
                request.getStatus()
        );
    }

    private User findUser(Long userId, String notFoundMessage) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException(notFoundMessage));
    }
}
