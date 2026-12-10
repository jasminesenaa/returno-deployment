package com.mabini.lost_found_backend.config;

import com.mabini.lost_found_backend.repository.UserRepository;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

/**
 * The role is stored in the login session when a user logs in. This filter
 * re-reads the role from the database on every request, so that promoting or
 * removing an admin takes effect immediately, without waiting for that
 * person to log out and in again.
 *
 * It is created in SecurityConfig and is not a Spring bean, so it only runs
 * once, inside the security filter chain.
 */
public class RoleSyncFilter extends OncePerRequestFilter {

    private final UserRepository userRepository;

    public RoleSyncFilter(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {

        Authentication current =
                SecurityContextHolder.getContext().getAuthentication();

        if (current instanceof UsernamePasswordAuthenticationToken
                && current.isAuthenticated()) {

            userRepository.findByEmail(current.getName()).ifPresent(user -> {

                String role = user.getRole() == null
                        ? "STUDENT"
                        : user.getRole().trim().toUpperCase();

                UsernamePasswordAuthenticationToken refreshed =
                        new UsernamePasswordAuthenticationToken(
                                current.getPrincipal(),
                                current.getCredentials(),
                                List.of(new SimpleGrantedAuthority(
                                        "ROLE_" + role)));

                // Use a new context for this request only, so the saved
                // session is not modified.

                SecurityContext context =
                        SecurityContextHolder.createEmptyContext();

                context.setAuthentication(refreshed);
                SecurityContextHolder.setContext(context);
            });
        }

        filterChain.doFilter(request, response);
    }
}
