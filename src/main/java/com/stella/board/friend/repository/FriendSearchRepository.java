package com.stella.board.friend.repository;

import com.stella.board.user.User;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

// 친구관계에 있는 사용자 닉네임으로 단건 조회용
public interface FriendSearchRepository {
    @Query("""
    select relation.friend.user_id
    from FriendRelation relation
    where relation.owner = :owner
      and relation.friend.nickname = :friendNickname
    """)
    Optional<Long> findFriendIdByOwnerAndFriendNickname(
            @Param("owner") User owner,
            @Param("friendNickname") String friendNickname
    );
}
