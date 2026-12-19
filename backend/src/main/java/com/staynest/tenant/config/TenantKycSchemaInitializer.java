package com.staynest.tenant.config;

import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Lazy;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
@Lazy(false)
public class TenantKycSchemaInitializer {

    private static final Logger log = LoggerFactory.getLogger(TenantKycSchemaInitializer.class);
    private final JdbcTemplate jdbc;

    public TenantKycSchemaInitializer(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @PostConstruct
    public void ensureTenantKycColumns() {
        try {
            jdbc.execute("ALTER TABLE tenants ADD COLUMN IF NOT EXISTS father_name VARCHAR(150)");
            jdbc.execute("ALTER TABLE tenants ADD COLUMN IF NOT EXISTS alternate_phone VARCHAR(30)");
            jdbc.execute("ALTER TABLE tenants ADD COLUMN IF NOT EXISTS aadhaar_front_photo TEXT");
            jdbc.execute("ALTER TABLE tenants ADD COLUMN IF NOT EXISTS aadhaar_back_photo TEXT");
            jdbc.execute("ALTER TABLE tenants ADD COLUMN IF NOT EXISTS aadhaar_verified BOOLEAN NOT NULL DEFAULT FALSE");
        } catch (Exception e) {
            log.warn("Could not ensure tenant KYC columns automatically: {}", e.getMessage());
        }
    }
}
