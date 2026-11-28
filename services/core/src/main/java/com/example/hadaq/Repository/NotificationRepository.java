package com.example.hadaq.Repository;

import com.example.hadaq.Entity.Notification;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface NotificationRepository extends JpaRepository<Notification, String> {

    List<Notification> findByRoleOrderByCreatedAtDesc(String role, Limit limit);

    List<Notification> findByRoleAndReadAtIsNullOrderByCreatedAtDesc(String role, Limit limit);

    List<Notification> findByRoleAndReadAtIsNull(String role);
}
