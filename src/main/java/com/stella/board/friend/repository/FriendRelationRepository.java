package com.stella.board.friend.repository;

import com.stella.board.friend.FriendRelation;
import com.stella.board.user.User;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

/**
 * 친구 관계 데이터를 다룬다.
 * Entity 필드명의 언더스코어는 Spring Data 메서드명에서 __로 표기한다.
 */
public interface FriendRelationRepository extends JpaRepository<FriendRelation, Long> {

    /** 특정 사용자의 친구 목록을 최신순으로 조회하고 친구 정보를 함께 가져온다. */
    // 메서드 명 끝 -OrderByCreatedAtDesc가 최신순 정렬을 기능 감지를 유발
    // @EntityGraph는 연관된 엔티티을 함께 가져오도록 지정함
    // FriendRelation.friend_id가 LAZY라서 친구 목록을 가져온 뒤 각 친구의 닉네임/프로필을 읽으면, 친구 수만큼 추가 조회가 나갈 수 있음
    @EntityGraph(attributePaths = "friend_id")
    List<FriendRelation> findByOwner__idOrderByCreatedAtDesc(User owner);

    /** ownerId에서 friendId 방향으로 저장된 친구 관계가 있는지 ID로 확인한다. */
    boolean existsByOwner__id_User__idAndFriend__id_User__id(Long ownerId, Long friendId);

    /** owner에서 friend 방향으로 저장된 관계를 삭제한다. 양쪽 삭제가 필요하면 반대 방향도 호출한다. */
    long deleteByOwner__idAndFriend__id(User owner, User friend);
}
