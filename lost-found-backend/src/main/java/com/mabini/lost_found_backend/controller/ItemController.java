
package com.mabini.lost_found_backend.controller;

import com.mabini.lost_found_backend.dto.ItemReportRequest;
import com.mabini.lost_found_backend.entity.Item;
import com.mabini.lost_found_backend.entity.ItemPhoto;
import com.mabini.lost_found_backend.entity.User;
import com.mabini.lost_found_backend.entity.Notification;
import com.mabini.lost_found_backend.repository.ClaimRepository;
import com.mabini.lost_found_backend.repository.ItemPhotoRepository;
import com.mabini.lost_found_backend.repository.ItemRepository;
import com.mabini.lost_found_backend.repository.UserRepository;
import com.mabini.lost_found_backend.repository.NotificationRepository;

import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;

import java.io.IOException;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.Optional;
import java.util.UUID;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/items")
@CrossOrigin(origins = {
        "http://127.0.0.1:5500",
        "http://localhost:5500",
        "https://returno-lost-and-found.netlify.app"
        
}, allowedHeaders = "*", methods = {
        RequestMethod.GET,
        RequestMethod.POST,
        RequestMethod.PUT,
        RequestMethod.DELETE,
        RequestMethod.OPTIONS
})
public class ItemController {

    private final ItemRepository itemRepository;
    private final UserRepository userRepository;
    private final NotificationRepository notificationRepository;
    private final ClaimRepository claimRepository;
    private final ItemPhotoRepository itemPhotoRepository;

    private static final long MAX_PHOTO_SIZE = 5 * 1024 * 1024;

    public ItemController(
            ItemRepository itemRepository,
            UserRepository userRepository,
            NotificationRepository notificationRepository,
            ClaimRepository claimRepository,
            ItemPhotoRepository itemPhotoRepository) {

        this.claimRepository = claimRepository;
        this.itemPhotoRepository = itemPhotoRepository;
        this.itemRepository = itemRepository;
        this.userRepository = userRepository;
        this.notificationRepository = notificationRepository;
    }

    // JSON ENDPOINTS

    @PostMapping("/lost")
    public ResponseEntity<String> reportLostItem(
            @RequestBody ItemReportRequest request,
            Authentication authentication) {

        return saveItemReport(request, "LOST", null, authentication);
    }

    @PostMapping("/found")
    public ResponseEntity<String> reportFoundItem(
            @RequestBody ItemReportRequest request,
            Authentication authentication) {

        return saveItemReport(request, "FOUND", null, authentication);
    }

    // MULTIPART ENDPOINTS WITH OPTIONAL PHOTOS

    @PostMapping(value = "/lost-with-photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<String> reportLostItemWithPhoto(
            @ModelAttribute ItemReportRequest request,
            @RequestParam(value = "photo", required = false) MultipartFile photo,
            Authentication authentication) {

        return saveItemReport(request, "LOST", photo, authentication);
    }

    @PostMapping(value = "/found-with-photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<String> reportFoundItemWithPhoto(
            @ModelAttribute ItemReportRequest request,
            @RequestParam(value = "photo", required = false) MultipartFile photo,
            Authentication authentication) {

        return saveItemReport(request, "FOUND", photo, authentication);
    }

    // SAVE ITEM REPORT

    private ResponseEntity<String> saveItemReport(
            ItemReportRequest request,
            String reportType,
            MultipartFile photo,
            Authentication authentication) {

        if (authentication == null) {
            return ResponseEntity.status(401)
                    .body("Please log in to submit a report.");
        }

        if (request.getItemName() == null
                || request.getItemName().isBlank()
                || request.getCategory() == null
                || request.getCategory().isBlank()
                || request.getDescription() == null
                || request.getDescription().isBlank()
                || request.getItemDate() == null
                || request.getLocation() == null
                || request.getLocation().isBlank()) {

            return ResponseEntity.badRequest()
                    .body("Please complete all required fields.");
        }

        // Get the reporter from the authenticated account.
        // Do not trust the email submitted by the frontend.

        Optional<User> foundUser = userRepository.findByEmail(authentication.getName());

        if (foundUser.isEmpty()) {
            return ResponseEntity.badRequest()
                    .body("Your account could not be found. Please log in again.");
        }

        LocalDate itemDate;

        try {
            itemDate = LocalDate.parse(request.getItemDate());
        } catch (DateTimeParseException exception) {
            return ResponseEntity.badRequest()
                    .body("Please provide a valid date.");
        }

        String photoPath = null;
        byte[] photoBytes = null;
        String photoContentType = null;

        if (photo != null && !photo.isEmpty()) {

            if (photo.getSize() > MAX_PHOTO_SIZE) {
                return ResponseEntity.badRequest()
                        .body("Photo must be 5 MB or smaller.");
            }

            String contentType = photo.getContentType();

            if (contentType == null
                    || !contentType.matches(
                            "(?i)image/(jpeg|png|webp|gif)")) {

                return ResponseEntity.badRequest()
                        .body("Please upload a JPG, PNG, WEBP, or GIF image.");
            }

            try {
                // Keep the photo in the database (not on the server disk),
                // so it is not lost when the server restarts or redeploys.
                photoBytes = photo.getBytes();
                photoContentType = contentType.toLowerCase();
                photoPath = "db/" + UUID.randomUUID();

            } catch (IOException exception) {
                return ResponseEntity.internalServerError()
                        .body("Unable to save the uploaded photo.");
            }
        }

        Item item = new Item();

        item.setItemName(request.getItemName().trim());
        item.setCategory(request.getCategory());
        item.setDescription(request.getDescription().trim());
        item.setItemDate(itemDate);
        item.setLocation(request.getLocation().trim());
        item.setAdditionalInfo(request.getAdditionalInfo());
        item.setReportType(reportType);
        item.setStatus("PENDING");
        item.setReporter(foundUser.get());
        item.setPhotoPath(photoPath);

        Item savedItem = itemRepository.save(item);

        if (photoBytes != null) {
            itemPhotoRepository.save(
                    new ItemPhoto(savedItem.getId(), photoContentType, photoBytes));
        }

        // Notify every admin account about the new report.

        for (User admin : userRepository.findByRoleIgnoreCase("ADMIN")) {

            Notification notification = new Notification();

            notification.setUser(admin);
            notification.setType("new_report");
            notification.setTitle("New Report");
            notification.setMessage(
                    foundUser.get().getFullName() + " reported a "
                            + reportType.toLowerCase() + " item: "
                            + savedItem.getItemName() + ".");

            notificationRepository.save(notification);
        }

        return ResponseEntity.ok(
                "Your " + reportType.toLowerCase()
                        + " item report has been submitted for review.");
    }

    // GET REPORTS SUBMITTED BY THE LOGGED-IN USER

    @GetMapping("/my-reports")
    public ResponseEntity<?> getMyReports(
            @RequestParam String email,
            Authentication authentication) {

        if (authentication == null
                || !email.equalsIgnoreCase(authentication.getName())) {

            return ResponseEntity.status(403)
                    .body("You are not allowed to access these reports.");
        }

        Optional<User> foundUser = userRepository.findByEmail(email);

        if (foundUser.isEmpty()) {
            return ResponseEntity.badRequest()
                    .body("Account not found.");
        }

        return ResponseEntity.ok(
                itemRepository.findByReporterOrderByCreatedAtDesc(
                        foundUser.get()));
    }

    // CHECK WHETHER THE LOGGED-IN USER CAN VIEW AN ITEM

    private boolean canViewItem(Item item, Authentication authentication) {

        if (authentication == null) {
            return false;
        }

        boolean isAdmin = authentication.getAuthorities().stream()
                .anyMatch(authority -> authority.getAuthority().equals("ROLE_ADMIN"));

        boolean isApproved = "APPROVED".equals(item.getStatus());

        boolean isReporter = item.getReporter() != null
                && item.getReporter().getEmail()
                        .equalsIgnoreCase(authentication.getName());

        return isAdmin || isApproved || isReporter;
    }

    // GET VISIBLE ITEMS

    @GetMapping
    public ResponseEntity<?> getAllItems(Authentication authentication) {

        if (authentication == null) {
            return ResponseEntity.status(401).build();
        }

        List<Item> visibleItems = itemRepository.findAll()
                .stream()
                .filter(item -> canViewItem(item, authentication))
                .toList();

        return ResponseEntity.ok(visibleItems);
    }

    // GET ONE ITEM BY ID

    @GetMapping("/{id}")
    public ResponseEntity<?> getItemById(
            @PathVariable Long id,
            Authentication authentication) {

        Optional<Item> foundItem = itemRepository.findById(id);

        if (foundItem.isEmpty()) {
            return ResponseEntity.notFound().build();
        }

        if (!canViewItem(foundItem.get(), authentication)) {
            return ResponseEntity.notFound().build();
        }

        return ResponseEntity.ok(foundItem.get());
    }

    // APPROVE AN ITEM REPORT

    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/{id}/approve")
    public ResponseEntity<?> approveItem(@PathVariable Long id) {

        Optional<Item> foundItem = itemRepository.findById(id);

        if (foundItem.isEmpty()) {
            return ResponseEntity.notFound().build();
        }

        Item item = foundItem.get();

        if (!"PENDING".equals(item.getStatus())) {
            return ResponseEntity.badRequest()
                    .body("Only pending reports can be approved.");
        }

        item.setStatus("APPROVED");
        itemRepository.save(item);

        Notification notification = new Notification();

        notification.setUser(item.getReporter());
        notification.setType("approved");
        notification.setTitle("Report Approved");
        notification.setMessage(
                "Your " + item.getReportType().toLowerCase()
                        + " report for " + item.getItemName()
                        + " has been approved.");

        notificationRepository.save(notification);

        return ResponseEntity.ok(
                "Item report approved successfully.");
    }

    // REJECT AN ITEM REPORT

    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/{id}/reject")
    public ResponseEntity<?> rejectItem(@PathVariable Long id) {

        Optional<Item> foundItem = itemRepository.findById(id);

        if (foundItem.isEmpty()) {
            return ResponseEntity.notFound().build();
        }

        Item item = foundItem.get();

        if (!"PENDING".equals(item.getStatus())) {
            return ResponseEntity.badRequest()
                    .body("Only pending reports can be rejected.");
        }

        item.setStatus("REJECTED");
        itemRepository.save(item);

        Notification notification = new Notification();

        notification.setUser(item.getReporter());
        notification.setType("rejected");
        notification.setTitle("Report Rejected");
        notification.setMessage(
                "Your " + item.getReportType().toLowerCase()
                        + " report for " + item.getItemName()
                        + " has been rejected.");

        notificationRepository.save(notification);

        return ResponseEntity.ok(
                "Item report rejected successfully.");
    }

    // DELETE AN ITEM REPORT
    // Admins can delete any report. A student can delete their own report
    // while it is still pending or was rejected.

    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<?> deleteItem(
            @PathVariable Long id,
            Authentication authentication) {

        if (authentication == null) {
            return ResponseEntity.status(401)
                    .body("Please log in first.");
        }

        Optional<Item> foundItem = itemRepository.findById(id);

        if (foundItem.isEmpty()) {
            return ResponseEntity.status(404)
                    .body("Report not found.");
        }

        Item item = foundItem.get();

        boolean isAdmin = authentication.getAuthorities().stream()
                .anyMatch(authority -> authority.getAuthority().equals("ROLE_ADMIN"));

        boolean isReporter = item.getReporter() != null
                && item.getReporter().getEmail() != null
                && item.getReporter().getEmail()
                        .equalsIgnoreCase(authentication.getName());

        if (!isAdmin && !isReporter) {
            return ResponseEntity.status(403)
                    .body("You are not allowed to delete this report.");
        }

        if (!isAdmin
                && !"PENDING".equals(item.getStatus())
                && !"REJECTED".equals(item.getStatus())) {

            return ResponseEntity.badRequest()
                    .body("Only pending or rejected reports can be deleted. "
                            + "Please contact an admin.");
        }

        // Remove everything that points to this item first.
        claimRepository.deleteAll(claimRepository.findByItem(item));

        if (itemPhotoRepository.existsById(id)) {
            itemPhotoRepository.deleteById(id);
        }

        itemRepository.delete(item);

        return ResponseEntity.ok("Report deleted successfully.");
    }

    // ADMIN REPORTS

    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/admin-reports")
    @Transactional(readOnly = true)
    public ResponseEntity<List<Map<String, Object>>> getAdminReports() {

        List<Map<String, Object>> reports = new ArrayList<>();

        for (Item item : itemRepository.findAll()) {

            Map<String, Object> report = new HashMap<>();

            report.put("id", item.getId());
            report.put("itemName", item.getItemName());
            report.put("category", item.getCategory());
            report.put("reportType", item.getReportType());
            report.put("itemDate", item.getItemDate());
            report.put("status", item.getStatus());
            report.put("reporterName", item.getReporter().getFullName());
            report.put("createdAt", item.getCreatedAt());

            reports.add(report);
        }

        return ResponseEntity.ok(reports);
    }
}
