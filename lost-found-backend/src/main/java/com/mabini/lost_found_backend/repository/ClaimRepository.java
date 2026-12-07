package com.mabini.lost_found_backend.repository;

import com.mabini.lost_found_backend.entity.Claim;
import com.mabini.lost_found_backend.entity.Item;
import com.mabini.lost_found_backend.entity.User;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ClaimRepository extends JpaRepository<Claim, Long> {

    List<Claim> findByClaimantOrderByCreatedAtDesc(User claimant);

    List<Claim> findByItem(Item item);

    boolean existsByItemAndClaimantAndStatus(
            Item item, User claimant, String status);
}