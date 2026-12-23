package com.stella.board.friend.repository;

import com.stella.board.friend.FriendRelation;
import com.stella.board.user.User;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

/**
 * 친구 관계 데이터를 다룬다.
 * 사용자 연관관계 필드(owner, friend)를 기준으로 JPA 파생 쿼리를 만든다.
 */
public interface FriendRelationRepository
        extends JpaRepository<FriendRelation, Long>, FriendSearchRepository {

    /** 특정 사용자의 친구 목록을 최신순으로 조회하고 친구 정보를 함께 가져온다. */
    // 메서드 명 끝 -OrderByCreatedAtDesc가 최신순 정렬을 기능 감지를 유발
    // @EntityGraph는 연관된 엔티티을 함께 가져오도록 지정함
    // 친구 목록을 읽을 때 친구 사용자 정보도 함께 조회한다.
    @EntityGraph(attributePaths = "friend")
    List<FriendRelation> findByOwnerOrderByCreatedAtDesc(User owner);

    /** 특정 사용자의 해당 친구 관계가 있는지 확인한다. -> owner의 방향 기준으로만 확인 */
    boolean existsByOwnerAndFriend(User owner, User friend);

    /** owner에서 friend 방향으로 저장된 관계를 삭제한다. 양쪽 삭제가 필요하면 반대 방향도 호출한다. */
    long deleteByOwnerAndFriend(User owner, User friend);

}
