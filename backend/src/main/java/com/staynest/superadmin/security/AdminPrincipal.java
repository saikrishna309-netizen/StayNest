package com.staynest.superadmin.security;

import com.staynest.superadmin.entity.AdminRole;
import com.staynest.superadmin.entity.AdminUser;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public class AdminPrincipal implements UserDetails {
    private final UUID id;
    private final String email;
    private final String fullName;
    private final String passwordHash;
    private final AdminRole role;
    private final boolean active;
    private final String sessionJti;

    public AdminPrincipal(AdminUser admin, String sessionJti) {
        this.id = admin.getId();
        this.email = admin.getEmail();
        this.fullName = admin.getFullName();
        this.passwordHash = admin.getPasswordHash();
        this.role = admin.getRole();
        this.active = admin.isActive();
        this.sessionJti = sessionJti;
    }

    public UUID getId() { return id; }
    public String getEmail() { return email; }
    public String getFullName() { return fullName; }
    public AdminRole getRole() { return role; }
    public String getSessionJti() { return sessionJti; }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(
                new SimpleGrantedAuthority("ROLE_" + role.name()),
                new SimpleGrantedAuthority("ROLE_SUPER_ADMIN_PORTAL")
        );
    }

    @Override public String getPassword() { return passwordHash; }
    @Override public String getUsername() { return email; }
    @Override public boolean isAccountNonExpired() { return true; }
    @Override public boolean isAccountNonLocked() { return active; }
    @Override public boolean isCredentialsNonExpired() { return true; }
    @Override public boolean isEnabled() { return active; }
}
