package com.staynest.superadmin.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.*;

@RestController
@RequestMapping("/api/v1/super-admin/dashboard")
public class SuperAdminDashboardController {

    private final JdbcTemplate jdbc;

    public SuperAdminDashboardController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/overview")
    public ResponseEntity<Map<String, Object>> getOverview(
            @RequestParam(defaultValue = "30d") String range,
            @RequestParam(required = false) String from,
            @RequestParam(required = false) String to) {

        Instant end = Instant.now();
        Instant start = switch (range) {
            case "today" -> LocalDate.now(ZoneOffset.UTC).atStartOfDay().toInstant(ZoneOffset.UTC);
            case "7d" -> end.minusSeconds(7 * 86400L);
            case "this_month" -> LocalDate.now(ZoneOffset.UTC).withDayOfMonth(1).atStartOfDay().toInstant(ZoneOffset.UTC);
            case "last_month" -> LocalDate.now(ZoneOffset.UTC).minusMonths(1).withDayOfMonth(1).atStartOfDay().toInstant(ZoneOffset.UTC);
            case "custom" -> from != null ? LocalDate.parse(from).atStartOfDay().toInstant(ZoneOffset.UTC) : end.minusSeconds(30 * 86400L);
            default -> end.minusSeconds(30 * 86400L);
        };
        if ("custom".equals(range) && to != null) {
            end = LocalDate.parse(to).plusDays(1).atStartOfDay().toInstant(ZoneOffset.UTC);
        } else if ("last_month".equals(range)) {
            end = LocalDate.now(ZoneOffset.UTC).withDayOfMonth(1).atStartOfDay().toInstant(ZoneOffset.UTC);
        }

        Map<String, Object> kpis = new LinkedHashMap<>();
        kpis.put("totalOwners", qLong("SELECT COUNT(*) FROM users WHERE role = 'ROLE_OWNER'"));
        kpis.put("activeOwners", qLong("SELECT COUNT(*) FROM users WHERE role = 'ROLE_OWNER' AND status = 'ACTIVE'"));
        kpis.put("inactiveOwners", qLong("SELECT COUNT(*) FROM users WHERE role = 'ROLE_OWNER' AND status = 'PENDING_VERIFICATION'"));
        kpis.put("suspendedOwners", qLong("SELECT COUNT(*) FROM users WHERE role = 'ROLE_OWNER' AND status = 'SUSPENDED'"));

        kpis.put("totalProperties", qLong("SELECT COUNT(*) FROM properties"));
        kpis.put("pgProperties", qLong("SELECT COUNT(*) FROM properties WHERE property_type = 'PG'"));
        kpis.put("hostelProperties", qLong("SELECT COUNT(*) FROM properties WHERE property_type = 'HOSTEL'"));
        kpis.put("coLivingProperties", qLong("SELECT COUNT(*) FROM properties WHERE property_type = 'CO_LIVING'"));
        kpis.put("rentalBuildingProperties", qLong("SELECT COUNT(*) FROM properties WHERE property_type = 'RENTAL_BUILDING'"));

        kpis.put("totalTenants", qLong("SELECT COUNT(*) FROM tenants"));
        kpis.put("totalBeds", qLong("SELECT COUNT(*) FROM beds"));
        kpis.put("occupiedBeds", qLong("SELECT COUNT(*) FROM beds WHERE status = 'OCCUPIED'"));
        kpis.put("availableBeds", qLong("SELECT COUNT(*) FROM beds WHERE status = 'AVAILABLE'"));

        kpis.put("activeSubscriptions", qLong("SELECT COUNT(*) FROM owner_subscriptions WHERE status = 'ACTIVE'"));
        kpis.put("trialSubscriptions", qLong("SELECT COUNT(*) FROM owner_subscriptions WHERE status = 'TRIAL'"));
        kpis.put("expiredSubscriptions", qLong("SELECT COUNT(*) FROM owner_subscriptions WHERE status = 'EXPIRED'"));

        long mrrPaise = qLong("""
                SELECT COALESCE(SUM(sp.price_monthly_paise), 0)
                FROM owner_subscriptions os
                JOIN subscription_plans sp ON os.plan_id = sp.id
                WHERE os.status IN ('ACTIVE', 'TRIAL')
                """);
        long totalRevenuePaise = qLong("SELECT COALESCE(SUM(amount_paise), 0) FROM subscription_transactions WHERE status = 'SUCCESS'");
        kpis.put("mrrPaise", mrrPaise);
        kpis.put("totalRevenuePaise", totalRevenuePaise);

        // Trends
        List<Map<String, Object>> ownerTrends = jdbc.queryForList("""
                SELECT TO_CHAR(DATE_TRUNC('month', created_at), 'Mon YYYY') AS month,
                       COUNT(*) AS count
                FROM users
                WHERE role = 'ROLE_OWNER' AND created_at BETWEEN ? AND ?
                GROUP BY DATE_TRUNC('month', created_at)
                ORDER BY DATE_TRUNC('month', created_at)
                """, Timestamp.from(start), Timestamp.from(end));

        List<Map<String, Object>> propertyTrends = jdbc.queryForList("""
                SELECT TO_CHAR(DATE_TRUNC('month', created_at), 'Mon YYYY') AS month,
                       COUNT(*) AS count
                FROM properties
                WHERE created_at BETWEEN ? AND ?
                GROUP BY DATE_TRUNC('month', created_at)
                ORDER BY DATE_TRUNC('month', created_at)
                """, Timestamp.from(start), Timestamp.from(end));

        List<Map<String, Object>> revenueTrends = jdbc.queryForList("""
                SELECT TO_CHAR(DATE_TRUNC('month', created_at), 'Mon YYYY') AS month,
                       COALESCE(SUM(amount_paise), 0) / 100.0 AS revenueRupees
                FROM subscription_transactions
                WHERE status = 'SUCCESS' AND created_at BETWEEN ? AND ?
                GROUP BY DATE_TRUNC('month', created_at)
                ORDER BY DATE_TRUNC('month', created_at)
                """, Timestamp.from(start), Timestamp.from(end));

        List<Map<String, Object>> planDistribution = jdbc.queryForList("""
                SELECT sp.name AS name, COUNT(os.id) AS value
                FROM subscription_plans sp
                LEFT JOIN owner_subscriptions os ON os.plan_id = sp.id AND os.status IN ('ACTIVE','TRIAL')
                GROUP BY sp.name
                ORDER BY value DESC
                """);

        List<Map<String, Object>> propertyTypeDistribution = jdbc.queryForList("""
                SELECT property_type AS name, COUNT(*) AS value
                FROM properties
                GROUP BY property_type
                ORDER BY value DESC
                """);

        List<Map<String, Object>> stateDistribution = jdbc.queryForList("""
                SELECT COALESCE(c.state, 'Unspecified') AS state, COUNT(p.id) AS count
                FROM properties p
                LEFT JOIN cities c ON p.city_id = c.id
                GROUP BY c.state
                ORDER BY count DESC
                LIMIT 10
                """);

        List<Map<String, Object>> recentOwners = jdbc.queryForList("""
                SELECT id, full_name AS "fullName", email, phone, status, created_at AS "createdAt"
                FROM users
                WHERE role = 'ROLE_OWNER'
                ORDER BY created_at DESC
                LIMIT 6
                """);

        List<Map<String, Object>> recentTransactions = jdbc.queryForList("""
                SELECT st.id, u.full_name AS "ownerName", sp.name AS "planName",
                       st.amount_paise AS "amountPaise", st.status, st.payment_gateway AS "gateway",
                       st.created_at AS "createdAt"
                FROM subscription_transactions st
                LEFT JOIN users u ON st.owner_id = u.id
                LEFT JOIN subscription_plans sp ON st.plan_id = sp.id
                ORDER BY st.created_at DESC
                LIMIT 6
                """);

        List<Map<String, Object>> recentTickets = jdbc.queryForList("""
                SELECT st.id, st.ticket_number AS "ticketNumber", st.subject, st.priority, st.status,
                       u.full_name AS "ownerName", st.created_at AS "createdAt"
                FROM support_tickets st
                LEFT JOIN users u ON st.owner_id = u.id
                ORDER BY st.created_at DESC
                LIMIT 6
                """);

        List<Map<String, Object>> healthAlerts = jdbc.queryForList("""
                SELECT id, level, module, endpoint, message, created_at AS "createdAt"
                FROM system_health_logs
                WHERE level IN ('ERROR', 'WARN')
                ORDER BY created_at DESC
                LIMIT 6
                """);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("kpis", kpis);
        result.put("ownerTrends", ownerTrends);
        result.put("propertyTrends", propertyTrends);
        result.put("revenueTrends", revenueTrends);
        result.put("planDistribution", planDistribution);
        result.put("propertyTypeDistribution", propertyTypeDistribution);
        result.put("stateDistribution", stateDistribution);
        result.put("recentOwners", recentOwners);
        result.put("recentTransactions", recentTransactions);
        result.put("recentTickets", recentTickets);
        result.put("healthAlerts", healthAlerts);
        return ResponseEntity.ok(result);
    }

    private long qLong(String sql) {
        Long val = jdbc.queryForObject(sql, Long.class);
        return val != null ? val : 0L;
    }
}
