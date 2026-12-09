
package com.mabini.lost_found_backend.controller;

import com.mabini.lost_found_backend.entity.Notification;
import com.mabini.lost_found_backend.entity.User;
import com.mabini.lost_found_backend.repository.NotificationRepository;
import com.mabini.lost_found_backend.repository.UserRepository;

import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;

import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/notifications")
@CrossOrigin(origins = {
        "http://127.0.0.1:5500",
        "http://localhost:5500"
})
public class NotificationController {

    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;

    public NotificationController(
            NotificationRepository notificationRepository,
            UserRepository userRepository) {

        this.notificationRepository = notificationRepository;
        this.userRepository = userRepository;
    }

    // GET NOTIFICATIONS FOR THE LOGGED-IN USER

    @GetMapping
    public ResponseEntity<?> getNotifications(
            @RequestParam String email,
            Authentication authentication) {

        if (authentication == null ||
                !email.equalsIgnoreCase(authentication.getName())) {

            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

        Optional<User> userOptional = userRepository.findByEmail(email);

        if (userOptional.isEmpty()) {
            return ResponseEntity.notFound().build();
        }

        User user = userOptional.get();

        List<Map<String, Object>> notifications =
                notificationRepository.findByUserOrderByCreatedAtDesc(user)
                        .stream()
                        .map(notification -> {

                            Map<String, Object> data = new HashMap<>();

                            data.put("id", notification.getId());
                            data.put("type", notification.getType());
                            data.put("title", notification.getTitle());
                            data.put("text", notification.getMessage());
                            data.put("unread", !notification.isRead());
                            // Include the server's UTC offset so browsers show the correct local time.
                            data.put("createdAt", notification.getCreatedAt() == null
                                    ? null
                                    : notification.getCreatedAt()
                                            .atZone(ZoneId.systemDefault())
                                            .toOffsetDateTime());

                            return data;
                        })
                        .toList();

        return ResponseEntity.ok(notifications);
    }

    // MARK A NOTIFICATION AS READ

    @PutMapping("/{id}/read")
    public ResponseEntity<?> markAsRead(
            @PathVariable Long id,
            Authentication authentication) {

        if (authentication == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        Optional<Notification> notificationOptional =
                notificationRepository.findById(id);

        if (notificationOptional.isEmpty()) {
            return ResponseEntity.notFound().build();
        }

        Notification notification = notificationOptional.get();

        // Verify notification ownership

        if (!notification.getUser().getEmail()
                .equalsIgnoreCase(authentication.getName())) {

            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body("You are not allowed to access this notification.");
        }

        notification.setRead(true);
        notificationRepository.save(notification);

        return ResponseEntity.ok("Notification marked as read.");
    }
}
