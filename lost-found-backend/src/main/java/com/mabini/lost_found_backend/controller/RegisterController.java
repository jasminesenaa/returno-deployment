package com.mabini.lost_found_backend.controller;

import com.mabini.lost_found_backend.dto.RegisterRequest;
import com.mabini.lost_found_backend.entity.User;
import com.mabini.lost_found_backend.repository.UserRepository;

import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/register")
@CrossOrigin(origins = { "http://127.0.0.1:5500", "http://localhost:5500" })
public class RegisterController {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public RegisterController(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder) {

        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @PostMapping
    public ResponseEntity<String> register(@RequestBody RegisterRequest request) {

        if (userRepository.existsByStudentId(request.getStudentId())) {
            return ResponseEntity.badRequest()
                    .body("Student ID is already registered.");
        }

        if (userRepository.existsByEmail(request.getEmail())) {
            return ResponseEntity.badRequest()
                    .body("Email is already registered.");
        }

        User user = new User();

        user.setFullName(request.getFullName());
        user.setStudentId(request.getStudentId());
        user.setEmail(request.getEmail());
        user.setCourse(request.getCourse());

        // Hash the password before saving
        user.setPassword(passwordEncoder.encode(request.getPassword()));

        // All newly registered accounts are students
        user.setRole("STUDENT");

        userRepository.save(user);

        return ResponseEntity.ok("Account created successfully.");
    }
}