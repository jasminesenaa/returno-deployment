
package com.mabini.lost_found_backend.controller;

import com.mabini.lost_found_backend.entity.User;
import com.mabini.lost_found_backend.repository.UserRepository;
import com.mabini.lost_found_backend.config.CustomUserDetailsService;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.Optional;

@RestController
@RequestMapping("/api/login")
public class LoginController {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final CustomUserDetailsService userDetailsService;
    private final SecurityContextRepository securityContextRepository;

    public LoginController(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            CustomUserDetailsService userDetailsService,
            SecurityContextRepository securityContextRepository) {

        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.userDetailsService = userDetailsService;
        this.securityContextRepository = securityContextRepository;
    }

    // LOGIN

    @PostMapping
    public ResponseEntity<String> login(
            @RequestBody LoginRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse) {

        Optional<User> user = userRepository.findByEmail(request.getEmail());

        if (user.isEmpty()) {
            return ResponseEntity.status(401)
                    .body("Invalid email or password.");
        }

        if (!passwordEncoder.matches(
                request.getPassword(),
                user.get().getPassword())) {

            return ResponseEntity.status(401)
                    .body("Invalid email or password.");
        }

        // Prevent session fixation by replacing any existing session.

        HttpSession existingSession = httpRequest.getSession(false);

        if (existingSession != null) {
            existingSession.invalidate();
        }

        UserDetails userDetails = userDetailsService.loadUserByUsername(request.getEmail());

        UsernamePasswordAuthenticationToken authentication = new UsernamePasswordAuthenticationToken(
                userDetails,
                null,
                userDetails.getAuthorities());

        SecurityContext context = SecurityContextHolder.createEmptyContext();

        context.setAuthentication(authentication);

        SecurityContextHolder.setContext(context);

        securityContextRepository.saveContext(
                context,
                httpRequest,
                httpResponse);

        return ResponseEntity.ok("Login successful.");
    }

    // LOGOUT

    @PostMapping("/logout")
    public ResponseEntity<String> logout(
            HttpServletRequest httpRequest) {

        // Clear the current security context.

        SecurityContextHolder.clearContext();

        // Invalidate the existing session.

        HttpSession session = httpRequest.getSession(false);

        if (session != null) {
            session.invalidate();
        }

        return ResponseEntity.ok("Logout successful.");
    }

    // LOGIN REQUEST

    public static class LoginRequest {

        private String email;
        private String password;

        public String getEmail() {
            return email;
        }

        public void setEmail(String email) {
            this.email = email;
        }

        public String getPassword() {
            return password;
        }

        public void setPassword(String password) {
            this.password = password;
        }
    }
}
