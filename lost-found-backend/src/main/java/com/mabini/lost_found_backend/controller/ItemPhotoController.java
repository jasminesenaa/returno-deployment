package com.mabini.lost_found_backend.controller;

import com.mabini.lost_found_backend.entity.Item;
import com.mabini.lost_found_backend.entity.ItemPhoto;
import com.mabini.lost_found_backend.repository.ClaimRepository;
import com.mabini.lost_found_backend.repository.ItemPhotoRepository;
import com.mabini.lost_found_backend.repository.ItemRepository;

import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import java.nio.file.Files;
import java.nio.file.Path;

@RestController
public class ItemPhotoController {

    private final ItemRepository itemRepository;
    private final ItemPhotoRepository itemPhotoRepository;
    private final ClaimRepository claimRepository;

    private final Path uploadDirectory = Path.of("uploads")
            .toAbsolutePath()
            .normalize();

    public ItemPhotoController(
            ItemRepository itemRepository,
            ItemPhotoRepository itemPhotoRepository,
            ClaimRepository claimRepository) {
        this.itemRepository = itemRepository;
        this.itemPhotoRepository = itemPhotoRepository;
        this.claimRepository = claimRepository;
    }

    @GetMapping("/api/items/{id}/photo")
    public ResponseEntity<Resource> getItemPhoto(
            @PathVariable Long id,
            Authentication authentication) {

        Item item = itemRepository.findById(id).orElse(null);

        if (item == null || authentication == null) {
            return ResponseEntity.notFound().build();
        }

        boolean isAdmin = authentication.getAuthorities()
                .stream()
                .anyMatch(authority -> authority.getAuthority().equals("ROLE_ADMIN"));

        boolean isApproved = "APPROVED".equalsIgnoreCase(item.getStatus());

        boolean isReporter = item.getReporter() != null
                && item.getReporter().getEmail() != null
                && item.getReporter().getEmail()
                        .equalsIgnoreCase(authentication.getName());

        boolean hasClaim = claimRepository.existsByItem_IdAndClaimant_Email(
                item.getId(), authentication.getName());

        if (!isAdmin && !isApproved && !isReporter && !hasClaim) {
            return ResponseEntity.notFound().build();
        }

        // Newer photos are stored in the database.
        ItemPhoto storedPhoto = itemPhotoRepository.findById(id).orElse(null);

        if (storedPhoto != null && storedPhoto.getData() != null) {
            return ResponseEntity.ok()
                    .header(HttpHeaders.CACHE_CONTROL, "no-store")
                    .contentType(MediaType.parseMediaType(
                            storedPhoto.getContentType()))
                    .body(new ByteArrayResource(storedPhoto.getData()));
        }

        // Older photos were saved as files on the server disk.
        String photoPath = item.getPhotoPath();

        if (photoPath == null || photoPath.isBlank()) {
            return ResponseEntity.notFound().build();
        }

        String filename;

        try {
            filename = Path.of(photoPath.replace("\\", "/"))
                    .getFileName()
                    .toString();
        } catch (Exception e) {
            return ResponseEntity.notFound().build();
        }

        Path file = uploadDirectory.resolve(filename).normalize();

        if (!file.startsWith(uploadDirectory)
                || !Files.isRegularFile(file)) {
            return ResponseEntity.notFound().build();
        }

        Resource resource = new FileSystemResource(file);

        MediaType contentType;

        String lowerFilename = filename.toLowerCase();

        if (lowerFilename.endsWith(".jpg")
                || lowerFilename.endsWith(".jpeg")) {
            contentType = MediaType.IMAGE_JPEG;
        } else if (lowerFilename.endsWith(".png")) {
            contentType = MediaType.IMAGE_PNG;
        } else if (lowerFilename.endsWith(".webp")) {
            contentType = MediaType.parseMediaType("image/webp");
        } else if (lowerFilename.endsWith(".gif")) {
            contentType = MediaType.parseMediaType("image/gif");
        } else {
            return ResponseEntity.notFound().build();
        }

        return ResponseEntity.ok()
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .contentType(contentType)
                .body(resource);
    }
}