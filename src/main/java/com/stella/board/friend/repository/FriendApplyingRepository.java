package com.stella.board.friend.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface FriendApplyingRepository<FriendApplying> extends JpaRepository<FriendApplying, Long> {

}
