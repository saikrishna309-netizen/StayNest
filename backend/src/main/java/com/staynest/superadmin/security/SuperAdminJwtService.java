package com.staynest.superadmin.security;

import com.staynest.superadmin.entity.AdminUser;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.UUID;

@Component
public class SuperAdminJwtService {

    private final SecretKey key;
    private final long sessionExpirationMs;

    public SuperAdminJwtService(
            @Value("${staynest.superadmin.jwt.secret:staynestSuperAdminPortalDedicatedJwtSecretKey256BitsMinimum2026!}") String secret,
            @Value("${staynest.superadmin.jwt.expiration-ms:28800000}") long sessionExpirationMs) {
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.sessionExpirationMs = sessionExpirationMs; // default 8 hours
    }

    public String generateAdminToken(AdminUser admin, String jti) {
        Date now = new Date();
        Date exp = new Date(now.getTime() + sessionExpirationMs);
        return Jwts.builder()
                .subject(admin.getId().toString())
                .id(jti)
                .claim("email", admin.getEmail())
                .claim("role", admin.getRole().name())
                .claim("scope", "SUPER_ADMIN_PORTAL")
                .issuedAt(now)
                .expiration(exp)
                .signWith(key)
                .compact();
    }

    public long getSessionExpirationMs() {
        return sessionExpirationMs;
    }

    public Claims parseClaims(String token) {
        return Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload();
    }

    public boolean validateAdminToken(String token) {
        try {
            Claims claims = parseClaims(token);
            return "SUPER_ADMIN_PORTAL".equals(claims.get("scope", String.class));
        } catch (JwtException | IllegalArgumentException e) {
            return false;
        }
    }

    public UUID getAdminId(String token) {
        return UUID.fromString(parseClaims(token).getSubject());
    }

    public String getJti(String token) {
        return parseClaims(token).getId();
    }
}
