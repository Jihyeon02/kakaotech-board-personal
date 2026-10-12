package com.stella.board.friend.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface FriendRelationRepository<FriendRelation> extends JpaRepository<FriendRelation, Long> {
    List<FriendRelation> findByOwnerId(Long OwnerID);

    @Override
    Optional<FriendRelation> findByOwnerId(Long ownerId);
}
