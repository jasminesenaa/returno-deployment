package com.mabini.lost_found_backend.controller;

import com.mabini.lost_found_backend.entity.Claim;
import com.mabini.lost_found_backend.entity.Item;
import com.mabini.lost_found_backend.entity.Notification;
import com.mabini.lost_found_backend.entity.User;

import com.mabini.lost_found_backend.repository.ClaimRepository;
import com.mabini.lost_found_backend.repository.ItemRepository;
import com.mabini.lost_found_backend.repository.UserRepository;
import com.mabini.lost_found_backend.repository.NotificationRepository;

import jakarta.transaction.Transactional;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/claims")
@CrossOrigin(origins = {
        "http://127.0.0.1:5500",
        "http://localhost:5500"
})
public class ClaimController {

    private final ClaimRepository claimRepository;
    private final ItemRepository itemRepository;
    private final UserRepository userRepository;
    private final NotificationRepository notificationRepository;

    public ClaimController(
            ClaimRepository claimRepository,
            ItemRepository itemRepository,
            UserRepository userRepository,
            NotificationRepository notificationRepository) {

        this.claimRepository = claimRepository;
        this.itemRepository = itemRepository;
        this.userRepository = userRepository;
        this.notificationRepository = notificationRepository;
    }

    // SUBMIT A NEW CLAIM

    @PostMapping
    @Transactional
    public ResponseEntity<?> submitClaim(
            @RequestBody Map<String, String> request,
            Authentication authentication) {

        if (authentication == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body("Please log in to submit a claim.");
        }

        // Claims are for students. Admins review claims, they do not make them.

        boolean isAdmin = authentication.getAuthorities().stream()
                .anyMatch(authority -> authority.getAuthority().equals("ROLE_ADMIN"));

        if (isAdmin) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body("Admin accounts cannot submit claims.");
        }

        String itemId = request.get("itemId");
        String verificationQuestion = request.get("verificationQuestion");
        String claimReason = request.get("claimReason");

        if (itemId == null
                || verificationQuestion == null
                || claimReason == null
                || verificationQuestion.isBlank()
                || claimReason.isBlank()) {

            return ResponseEntity.badRequest()
                    .body("Please complete all claim fields.");
        }

        // Use the authenticated account, not the email from the frontend.

        User claimant = userRepository
                .findByEmail(authentication.getName())
                .orElse(null);

        if (claimant == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body("Student account not found.");
        }

        Item item;

        try {
            Long id = Long.parseLong(itemId);
            item = itemRepository.findById(id).orElse(null);

        } catch (NumberFormatException e) {
            return ResponseEntity.badRequest()
                    .body("Invalid item ID.");
        }

        if (item == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body("Item not found.");
        }

        if (!"FOUND".equalsIgnoreCase(item.getReportType())
                || !"APPROVED".equalsIgnoreCase(item.getStatus())) {

            return ResponseEntity.badRequest()
                    .body("Only approved found items can be claimed.");
        }

        // Prevent the reporter from claiming their own item

        if (item.getReporter() != null
                && item.getReporter().getId().equals(claimant.getId())) {

            return ResponseEntity.badRequest()
                    .body("You cannot claim an item you reported.");
        }

        // Prevent duplicate pending claims for the same item

        boolean alreadyPending = claimRepository
                .existsByItemAndClaimantAndStatus(item, claimant, "PENDING");

        if (alreadyPending) {
            return ResponseEntity.badRequest()
                    .body("You already have a pending claim for this item.");
        }

        Claim claim = new Claim();

        claim.setItem(item);
        claim.setClaimant(claimant);
        claim.setVerificationQuestion(verificationQuestion.trim());
        claim.setClaimReason(claimReason.trim());
        claim.setStatus("PENDING");

        claimRepository.save(claim);

        return ResponseEntity.ok("Claim submitted successfully.");
    }

    // RETRIEVE CLAIMS OF THE LOGGED-IN STUDENT

    @GetMapping("/my-claims")
    @Transactional
    public ResponseEntity<?> getMyClaims(
            @RequestParam String email,
            Authentication authentication) {

        if (authentication == null
                || !email.equalsIgnoreCase(authentication.getName())) {

            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body("You are not allowed to access these claims.");
        }

        User claimant = userRepository.findByEmail(email).orElse(null);

        if (claimant == null) {
            return ResponseEntity.notFound().build();
        }

        List<Map<String, Object>> claims = claimRepository
                .findByClaimantOrderByCreatedAtDesc(claimant)
                .stream()
                .map(claim -> {

                    Map<String, Object> data = new HashMap<>();

                    data.put("id", claim.getId());
                    data.put("itemId", claim.getItem().getId());
                    data.put("itemName", claim.getItem().getItemName());
                    data.put("claimDate", claim.getCreatedAt());
                    data.put("status", claim.getStatus());
                    data.put("lastUpdate", claim.getUpdatedAt());

                    return data;
                })
                .toList();

        return ResponseEntity.ok(claims);
    }

    // DELETE A CLAIM
    // An admin can delete any claim. A student can delete only their own claim,
    // and only while it is still PENDING (cancel) or already REJECTED.

    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<String> deleteClaim(
            @PathVariable Long id,
            Authentication authentication) {

        if (authentication == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body("Please log in.");
        }

        Claim claim = claimRepository.findById(id).orElse(null);

        if (claim == null) {
            return ResponseEntity.notFound().build();
        }

        boolean isAdmin = authentication.getAuthorities().stream()
                .anyMatch(authority -> authority.getAuthority().equals("ROLE_ADMIN"));

        boolean isOwner = claim.getClaimant() != null
                && claim.getClaimant().getEmail() != null
                && claim.getClaimant().getEmail()
                        .equalsIgnoreCase(authentication.getName());

        if (!isAdmin && !isOwner) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body("You cannot delete this claim.");
        }

        if (!isAdmin && "APPROVED".equalsIgnoreCase(claim.getStatus())) {
            return ResponseEntity.badRequest()
                    .body("An approved claim cannot be deleted.");
        }

        claimRepository.delete(claim);

        return ResponseEntity.ok("Claim deleted.");
    }

    // RETRIEVE ALL CLAIMS FOR ADMIN

    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping
    @Transactional
    public ResponseEntity<List<Map<String, Object>>> getAllClaims() {

        List<Map<String, Object>> claims = claimRepository.findAll()
                .stream()
                .map(claim -> {

                    Map<String, Object> data = new HashMap<>();

                    data.put("id", claim.getId());
                    data.put("itemId", claim.getItem().getId());
                    data.put("itemName", claim.getItem().getItemName());
                    data.put("claimantName",
                            claim.getClaimant().getFullName());
                    data.put("claimantEmail",
                            claim.getClaimant().getEmail());
                    data.put("claimantStudentId",
                            claim.getClaimant().getStudentId());
                    data.put("claimantCourse",
                            claim.getClaimant().getCourse());
                    data.put("verification",
                            claim.getVerificationQuestion());
                    data.put("claimReason", claim.getClaimReason());

                    // The student who found the item (holds or handed it in).

                    User finder = claim.getItem().getReporter();

                    if (finder != null) {
                        data.put("finderName", finder.getFullName());
                        data.put("finderStudentId", finder.getStudentId());
                        data.put("finderCourse", finder.getCourse());
                        data.put("finderEmail", finder.getEmail());
                    }

                    data.put("claimDate", claim.getCreatedAt());
                    data.put("status", claim.getStatus());
                    data.put("lastUpdate", claim.getUpdatedAt());

                    return data;
                })
                .toList();

        return ResponseEntity.ok(claims);
    }

    // APPROVE A CLAIM

    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/{id}/approve")
    @Transactional
    public ResponseEntity<?> approveClaim(@PathVariable Long id) {

        Claim claim = claimRepository.findById(id).orElse(null);

        if (claim == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body("Claim not found.");
        }

        if (!"PENDING".equalsIgnoreCase(claim.getStatus())) {
            return ResponseEntity.badRequest()
                    .body("This claim has already been processed.");
        }

        Item item = claim.getItem();

        if (!"APPROVED".equalsIgnoreCase(item.getStatus())
                || !"FOUND".equalsIgnoreCase(item.getReportType())) {

            return ResponseEntity.badRequest()
                    .body("This item is no longer available for claiming.");
        }

        claim.setStatus("APPROVED");
        item.setStatus("CLAIMED");

        claimRepository.save(claim);
        itemRepository.save(item);

        createClaimNotification(
                claim.getClaimant(),
                "Your claim for " + item.getItemName()
                        + " has been approved.");

        // Let the student who found the item know it has been claimed.

        if (item.getReporter() != null) {
            createClaimNotification(
                    item.getReporter(),
                    "A claim for your found item " + item.getItemName()
                            + " has been approved. The OSA office will coordinate the return.");
        }

        return ResponseEntity.ok("Claim approved successfully.");
    }

    // REJECT A CLAIM

    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/{id}/reject")
    @Transactional
    public ResponseEntity<?> rejectClaim(@PathVariable Long id) {

        Claim claim = claimRepository.findById(id).orElse(null);

        if (claim == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body("Claim not found.");
        }

        if (!"PENDING".equalsIgnoreCase(claim.getStatus())) {
            return ResponseEntity.badRequest()
                    .body("This claim has already been processed.");
        }

        claim.setStatus("REJECTED");
        claimRepository.save(claim);

        createClaimNotification(
                claim.getClaimant(),
                "Your claim for " + claim.getItem().getItemName()
                        + " has been rejected.");

        return ResponseEntity.ok("Claim rejected successfully.");
    }

    // CREATE A NOTIFICATION FOR A CLAIMANT

    private void createClaimNotification(User user, String message) {

        Notification notification = new Notification();

        notification.setUser(user);
        notification.setType("claim");
        notification.setTitle("Claim Update");
        notification.setMessage(message);

        notificationRepository.save(notification);
    }
}