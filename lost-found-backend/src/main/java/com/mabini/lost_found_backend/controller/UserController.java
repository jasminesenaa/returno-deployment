
package com.mabini.lost_found_backend.controller;

import com.mabini.lost_found_backend.entity.Notification;
import com.mabini.lost_found_backend.entity.User;
import com.mabini.lost_found_backend.repository.NotificationRepository;
import com.mabini.lost_found_backend.repository.UserRepository;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.SecurityContextRepository;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/users")
@CrossOrigin(origins = {
        "http://127.0.0.1:5500",
        "http://localhost:5500"
})
public class UserController {

    private final UserRepository userRepository;
    private final NotificationRepository notificationRepository;
    private final PasswordEncoder passwordEncoder;
    private final SecurityContextRepository securityContextRepository;

    public UserController(
            UserRepository userRepository,
            NotificationRepository notificationRepository,
            PasswordEncoder passwordEncoder,
            SecurityContextRepository securityContextRepository) {

        this.userRepository = userRepository;
        this.notificationRepository = notificationRepository;
        this.passwordEncoder = passwordEncoder;
        this.securityContextRepository = securityContextRepository;
    }

    // GET ALL USERS - ADMIN ONLY

    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping
    public ResponseEntity<?> getAllUsers() {

        List<Map<String, Object>> users = userRepository.findAll()
                .stream()
                .map(user -> {

                    Map<String, Object> data = new HashMap<>();

                    data.put("id", user.getId());
                    data.put("studentId", user.getStudentId());
                    data.put("fullName", user.getFullName());
                    data.put("email", user.getEmail());
                    data.put("course", user.getCourse());
                    data.put("role", user.getRole());

                    return data;
                })
                .toList();

        return ResponseEntity.ok(users);
    }

    // MAKE A USER AN ADMIN, OR REMOVE ADMIN ACCESS - ADMIN ONLY

    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/{id}/role")
    @Transactional
    public ResponseEntity<?> updateUserRole(
            @PathVariable Long id,
            @RequestBody Map<String, String> request,
            Authentication authentication) {

        String newRole = request.get("role") == null
                ? ""
                : request.get("role").trim().toUpperCase();

        if (!newRole.equals("ADMIN") && !newRole.equals("STUDENT")) {
            return ResponseEntity.badRequest()
                    .body("Role must be ADMIN or STUDENT.");
        }

        User target = userRepository.findById(id).orElse(null);

        if (target == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body("User not found.");
        }

        // An admin cannot change their own role (prevents lock-out).

        if (target.getEmail().equalsIgnoreCase(authentication.getName())) {
            return ResponseEntity.badRequest()
                    .body("You cannot change your own role.");
        }

        String currentRole = target.getRole() == null
                ? "STUDENT"
                : target.getRole().trim().toUpperCase();

        if (currentRole.equals(newRole)) {
            return ResponseEntity.badRequest()
                    .body("This user is already " + newRole.toLowerCase() + ".");
        }

        // There must always be at least one admin.

        if (currentRole.equals("ADMIN")
                && userRepository.findByRoleIgnoreCase("ADMIN").size() <= 1) {

            return ResponseEntity.badRequest()
                    .body("At least one admin must remain.");
        }

        target.setRole(newRole);
        userRepository.save(target);

        Notification notification = new Notification();

        notification.setUser(target);
        notification.setType("role");
        notification.setTitle("Account Role Updated");
        notification.setMessage(
                newRole.equals("ADMIN")
                        ? "You have been made an admin. Log out and log in again to open the admin dashboard."
                        : "Your admin access has been removed. You are now a student account.");

        notificationRepository.save(notification);

        return ResponseEntity.ok(
                target.getFullName() + " is now "
                        + (newRole.equals("ADMIN") ? "an admin." : "a student."));
    }

    // GET OWN USER PROFILE

    @GetMapping("/profile")
    public ResponseEntity<?> getUserProfile(
            @RequestParam String email,
            Authentication authentication) {

        if (authentication == null ||
                !email.equalsIgnoreCase(authentication.getName())) {

            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

        User user = userRepository.findByEmail(email).orElse(null);

        if (user == null) {
            return ResponseEntity.notFound().build();
        }

        Map<String, Object> profile = new HashMap<>();

        profile.put("id", user.getId());
        profile.put("fullName", user.getFullName());
        profile.put("studentId", user.getStudentId());
        profile.put("email", user.getEmail());
        profile.put("course", user.getCourse());
        profile.put("role", user.getRole());

        return ResponseEntity.ok(profile);
    }

    // UPDATE OWN USER PROFILE

    @PutMapping("/profile")
    public ResponseEntity<?> updateUserProfile(
            @RequestParam String currentEmail,
            @RequestBody Map<String, String> updates,
            Authentication authentication,
            HttpServletRequest request,
            HttpServletResponse response) {

        if (authentication == null ||
                !currentEmail.equalsIgnoreCase(authentication.getName())) {

            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

        User user = userRepository.findByEmail(currentEmail).orElse(null);

        if (user == null) {
            return ResponseEntity.notFound().build();
        }

        String fullName = updates.get("fullName");
        String studentId = updates.get("studentId");
        String email = updates.get("email");
        String course = updates.get("course");

        if (fullName == null || fullName.isBlank()
                || studentId == null || studentId.isBlank()
                || email == null || email.isBlank()
                || course == null || course.isBlank()) {

            return ResponseEntity.badRequest()
                    .body(Map.of("message",
                            "All profile fields are required."));
        }

        email = email.trim();
        studentId = studentId.trim();

        if (!email.equalsIgnoreCase(user.getEmail())
                && userRepository.existsByEmail(email)) {

            return ResponseEntity.badRequest()
                    .body(Map.of("message",
                            "Email is already registered."));
        }

        if (!studentId.equals(user.getStudentId())
                && userRepository.existsByStudentId(studentId)) {

            return ResponseEntity.badRequest()
                    .body(Map.of("message",
                            "Student ID is already registered."));
        }

        user.setFullName(fullName.trim());
        user.setStudentId(studentId);
        user.setEmail(email);
        user.setCourse(course.trim());

        User savedUser = userRepository.save(user);

        // Update the active session if the email changed

        if (!email.equalsIgnoreCase(authentication.getName())) {

            Authentication updatedAuthentication =
                    new UsernamePasswordAuthenticationToken(
                            email,
                            authentication.getCredentials(),
                            authentication.getAuthorities());

            SecurityContext context =
                    SecurityContextHolder.createEmptyContext();

            context.setAuthentication(updatedAuthentication);

            SecurityContextHolder.setContext(context);

            securityContextRepository.saveContext(
                    context, request, response);
        }

        Map<String, Object> profile = new HashMap<>();

        profile.put("id", savedUser.getId());
        profile.put("fullName", savedUser.getFullName());
        profile.put("studentId", savedUser.getStudentId());
        profile.put("email", savedUser.getEmail());
        profile.put("course", savedUser.getCourse());
        profile.put("role", savedUser.getRole());

        return ResponseEntity.ok(profile);
    }

    // CHANGE OWN PASSWORD

    @PutMapping("/password")
    public ResponseEntity<?> changePassword(
            @RequestParam String email,
            @RequestBody Map<String, String> passwordData,
            Authentication authentication) {

        if (authentication == null ||
                !email.equalsIgnoreCase(authentication.getName())) {

            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message",
                            "You are not allowed to change this account's password."));
        }

        String currentPassword = passwordData.get("currentPassword");
        String newPassword = passwordData.get("newPassword");
        String confirmPassword = passwordData.get("confirmPassword");

        if (currentPassword == null || currentPassword.isBlank()
                || newPassword == null || newPassword.isBlank()
                || confirmPassword == null || confirmPassword.isBlank()) {

            return ResponseEntity.badRequest()
                    .body(Map.of("message",
                            "All password fields are required."));
        }

        if (!newPassword.equals(confirmPassword)) {

            return ResponseEntity.badRequest()
                    .body(Map.of("message",
                            "New passwords do not match."));
        }

        User user = userRepository.findByEmail(email).orElse(null);

        if (user == null) {
            return ResponseEntity.notFound().build();
        }

        if (!passwordEncoder.matches(
                currentPassword, user.getPassword())) {

            return ResponseEntity.badRequest()
                    .body(Map.of("message",
                            "Current password is incorrect."));
        }

        user.setPassword(passwordEncoder.encode(newPassword));
        userRepository.save(user);

        return ResponseEntity.ok(
                Map.of("message",
                        "Password changed successfully."));
    }
}
