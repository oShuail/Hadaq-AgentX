package com.example.hadaq.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

// what the conservation engineer or the site manager is told (ntf_ + 12 hex). level: info | action | urgent
@Entity
@Table(name = "notifications", indexes = {
        @Index(name = "idx_notification_role", columnList = "role, created_at")
})
@Getter
@Setter
@NoArgsConstructor
public class Notification {

    @Id
    @Column(name = "notification_id", length = 40)
    private String notificationId;

    // conservator | site_manager
    @Column(nullable = false, length = 20)
    private String role;

    @Column(name = "approval_id", length = 40)
    private String approvalId;

    @Column(nullable = false, length = 10)
    private String level;

    @Column(name = "title_en", columnDefinition = "TEXT")
    private String titleEn;

    @Column(name = "title_ar", columnDefinition = "TEXT")
    private String titleAr;

    @Column(name = "body_en", columnDefinition = "TEXT")
    private String bodyEn;

    @Column(name = "body_ar", columnDefinition = "TEXT")
    private String bodyAr;

    @Column(length = 200)
    private String link;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "read_at")
    private Instant readAt;
}
