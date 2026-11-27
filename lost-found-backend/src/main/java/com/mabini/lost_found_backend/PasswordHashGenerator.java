package com.mabini.lost_found_backend;

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

public class PasswordHashGenerator {

    public static void main(String[] args) {

        BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

        String newPassword = "jasmine2007164";

        String hashedPassword = encoder.encode(newPassword);

        System.out.println("New BCrypt Hash:");
        System.out.println(hashedPassword);
    }
}