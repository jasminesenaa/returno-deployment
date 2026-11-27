package com.mabini.lost_found_backend.repository;

import com.mabini.lost_found_backend.entity.Notification;
import com.mabini.lost_found_backend.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface NotificationRepository extends JpaRepository<Notification, Long> {

    List<Notification> findByUserOrderByCreatedAtDesc(User user);

}