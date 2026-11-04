package com.stella.board.friend.repository;

import com.stella.board.friend.FriendApplying;
import com.stella.board.friend.RequestStatus;
import com.stella.board.user.User;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

import java.util.List;
import java.util.Optional;

/**
 * 친구 신청 데이터를 다룬다.
 * sender와 receiver는 Java Entity의 연관관계 필드명이므로 Spring Data가 메서드명으로 쿼리를 만든다.
 */
public interface FriendApplyingRepository extends JpaRepository<FriendApplying, Long> {

    /** 특정 수신자가 상태별로 받은 신청을 최신순으로 조회한다. */
    @EntityGraph(attributePaths = "sender")
    List<FriendApplying> findByReceiverAndStatusOrderByRequestedAtDesc(
            User receiver,
            RequestStatus status
    );

    /** 특정 발신자가 상태별로 보낸 신청을 최신순으로 조회한다. */
    @EntityGraph(attributePaths = "receiver")
    List<FriendApplying> findBySenderAndStatusOrderByRequestedAtDesc(
            User sender,
            RequestStatus status
    );

    /** 두 사용자 사이에 해당 상태의 신청이 있는지 확인한다. 방향을 바꿔 한 번 더 호출하면 양방향을 검사할 수 있다. */
    boolean existsBySenderAndReceiverAndStatus(
            User sender,
            User receiver,
            RequestStatus status
    );

    /** 발신자가 보낸 특정 상태의 신청을 잠근 상태로 조회한다. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<FriendApplying> findBySenderAndReceiverAndStatus(
            User sender,
            User receiver,
            RequestStatus status
    );

    /** 신청을 처리할 때 수신자 소유 여부와 함께 행을 잠가 중복 처리를 막는다. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<FriendApplying> findByIdAndReceiver(Long id, User receiver);
}
