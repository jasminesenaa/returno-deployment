package com.mabini.lost_found_backend.repository;

import com.mabini.lost_found_backend.entity.ItemPhoto;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ItemPhotoRepository extends JpaRepository<ItemPhoto, Long> {
}
