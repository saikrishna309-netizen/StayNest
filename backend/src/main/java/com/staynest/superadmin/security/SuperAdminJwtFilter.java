package com.staynest.superadmin.security;

import com.staynest.superadmin.entity.AdminSession;
import com.staynest.superadmin.entity.AdminUser;
import com.staynest.superadmin.repository.AdminSessionRepository;
import com.staynest.superadmin.repository.AdminUserRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

@Component
public class SuperAdminJwtFilter extends OncePerRequestFilter {

    private final SuperAdminJwtService jwtService;
    private final AdminUserRepository adminUserRepository;
    private final AdminSessionRepository sessionRepository;

    public SuperAdminJwtFilter(
            SuperAdminJwtService jwtService,
            AdminUserRepository adminUserRepository,
            AdminSessionRepository sessionRepository) {
        this.jwtService = jwtService;
        this.adminUserRepository = adminUserRepository;
        this.sessionRepository = sessionRepository;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        return !path.startsWith("/api/v1/super-admin/");
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {
        try {
            String bearer = request.getHeader("Authorization");
            if (StringUtils.hasText(bearer) && bearer.startsWith("Bearer ")) {
                String token = bearer.substring(7);
                if (jwtService.validateAdminToken(token)) {
                    UUID adminId = jwtService.getAdminId(token);
                    String jti = jwtService.getJti(token);
                    Optional<AdminSession> sessionOpt = sessionRepository.findByTokenJti(jti);
                    Optional<AdminUser> adminOpt = adminUserRepository.findById(adminId);

                    if (sessionOpt.isPresent() && adminOpt.isPresent()) {
                        AdminSession session = sessionOpt.get();
                        AdminUser admin = adminOpt.get();
                        if (!session.isRevoked()
                                && session.getExpiresAt().isAfter(Instant.now())
                                && admin.isActive()) {
                            AdminPrincipal principal = new AdminPrincipal(admin, jti);
                            UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                                    principal, null, principal.getAuthorities());
                            auth.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                            SecurityContextHolder.getContext().setAuthentication(auth);
                        }
                    }
                }
            }
        } catch (Exception ignored) {
        }
        filterChain.doFilter(request, response);
    }
}
