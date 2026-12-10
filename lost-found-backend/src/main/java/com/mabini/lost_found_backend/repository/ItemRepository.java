
package com.mabini.lost_found_backend.repository;

import com.mabini.lost_found_backend.entity.Item;
import com.mabini.lost_found_backend.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ItemRepository extends JpaRepository<Item, Long> {

    List<Item> findByReporterOrderByCreatedAtDesc(User reporter);

    List<Item> findByReportTypeAndStatus(String reportType, String status);
}
