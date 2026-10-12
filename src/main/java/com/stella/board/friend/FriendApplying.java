package com.stella.board.friend;

import com.stella.board.user.User;
import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Entity
@Table(
        name = "friend_applying",
        indexes = {
                @Index(
                        name = "idx_friend_applying_receiver_status_requested",
                        columnList = "receiver_id, status, requested_at"
                ),
                @Index(
                        name = "idx_friend_applying_sender_status_requested",
                        columnList = "sender_id, status, requested_at"
                )
        }
)
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class FriendApplying {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sender_id", nullable = false)
    private User sender;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "receiver_id", nullable = false)
    private User receiver;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sender_id", nullable = false)
    private User sender_profileUrl;

    @Column(name = "requested_at", nullable = false)
    private LocalDateTime requestedAt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private RequestStatus status;

    private FriendApplying(
            User sender,
            User receiver,
            User sender_profileUrl,
            LocalDateTime requestedAt
    ) {
        this.sender = sender;
        this.receiver = receiver;
        this.sender_profileUrl = sender_profileUrl;
        this.requestedAt = requestedAt;
        this.status = RequestStatus.WAITING;
    }

}
