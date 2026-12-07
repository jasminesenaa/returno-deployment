package com.mabini.lost_found_backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Lob;
import jakarta.persistence.Table;

/**
 * Stores an uploaded photo inside the database so it survives
 * server restarts and redeploys (files on the server disk do not).
 * One row per item; the id is the item's id.
 */
@Entity
@Table(name = "item_photos")
public class ItemPhoto {

    @Id
    private Long itemId;

    private String contentType;

    @Lob
    @Column(columnDefinition = "LONGBLOB")
    private byte[] data;

    public ItemPhoto() {
    }

    public ItemPhoto(Long itemId, String contentType, byte[] data) {
        this.itemId = itemId;
        this.contentType = contentType;
        this.data = data;
    }

    public Long getItemId() {
        return itemId;
    }

    public String getContentType() {
        return contentType;
    }

    public byte[] getData() {
        return data;
    }
}
