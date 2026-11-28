package com.stella.board.friend;

import com.stella.board.user.User;
import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Entity
@Table(
        name = "friend_relation",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_friend_relation_owner_friend",
                columnNames = {
                        "owner_id",
                        "friend_id"
                }
        )
) // Unique 제약 -> 같은 방향으로 친구 저장이 중복되는 것을 막아주는 처리
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
// Lombok에게 인자 없는 생성자를 protected 접근 수준으로 만들어 달라는 뜻이다.
public class FriendRelation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /*
     * 친구 목록의 주인.
     *
     * 예: owner=1, friend=5
     * → 1번 사용자의 친구 목록에 5번이 존재한다.
     */
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", nullable = false)
    private User owner;

    /*
     * owner 사용자의 친구.
     */
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "friend_id", nullable = false)
    private User friend;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    public FriendRelation(User owner, User friend, LocalDateTime createdAt) {
        this.owner = owner;
        this.friend = friend;
        this.createdAt = createdAt;
    }

}
