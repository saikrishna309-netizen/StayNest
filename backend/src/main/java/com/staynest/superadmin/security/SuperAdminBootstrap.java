package com.staynest.superadmin.security;

import com.staynest.superadmin.entity.AdminRole;
import com.staynest.superadmin.entity.AdminUser;
import com.staynest.superadmin.repository.AdminUserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;
import java.sql.Connection;

@Component
public class SuperAdminBootstrap implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(SuperAdminBootstrap.class);

    private final AdminUserRepository adminUserRepository;
    private final PasswordEncoder passwordEncoder;
    private final DataSource dataSource;

    @Value("${staynest.superadmin.bootstrap.email:superadmin@staynest.in}")
    private String bootstrapEmail;

    @Value("${staynest.superadmin.bootstrap.password:StayNest@Admin2026}")
    private String bootstrapPassword;

    public SuperAdminBootstrap(
            AdminUserRepository adminUserRepository,
            PasswordEncoder passwordEncoder,
            DataSource dataSource) {
        this.adminUserRepository = adminUserRepository;
        this.passwordEncoder = passwordEncoder;
        this.dataSource = dataSource;
    }

    @Override
    public void run(String... args) {
        try (Connection conn = dataSource.getConnection()) {
            ScriptUtils.executeSqlScript(conn, new ClassPathResource("db/migration/V6__super_admin_portal.sql"));
            ScriptUtils.executeSqlScript(conn, new ClassPathResource("db/migration/V7__super_admin_advanced_upgrade.sql"));
            ScriptUtils.executeSqlScript(conn, new ClassPathResource("db/migration/V8__sync_149_399_plans.sql"));
            ScriptUtils.executeSqlScript(conn, new ClassPathResource("db/migration/V9__owner_kyc_aadhaar_and_alerts.sql"));
            ScriptUtils.executeSqlScript(conn, new ClassPathResource("db/migration/V10__property_photos_text_url.sql"));
            ScriptUtils.executeSqlScript(conn, new ClassPathResource("db/migration/V11__owner_profile_photos.sql"));
            ScriptUtils.executeSqlScript(conn, new ClassPathResource("db/migration/V12__maintenance_and_electricity.sql"));
            log.info("Verified Super Admin Portal schema (V6, V7, V8, V9, V10, V11 & V12)");
        } catch (Exception e) {
            log.warn("Super Admin schema check warning: {}", e.getMessage());
        }

        if (adminUserRepository.count() == 0) {
            AdminUser superAdmin = new AdminUser();
            superAdmin.setEmail(bootstrapEmail.toLowerCase());
            superAdmin.setFullName("StayNest Super Admin");
            superAdmin.setPasswordHash(passwordEncoder.encode(bootstrapPassword));
            superAdmin.setRole(AdminRole.SUPER_ADMIN);
            superAdmin.setPermissionsJson("[\"*\"]");
            superAdmin.setActive(true);
            superAdmin.setEmailVerified(true);
            adminUserRepository.save(superAdmin);
            log.info("Bootstrapped initial Super Admin account: {}", bootstrapEmail);
        }
    }
}
