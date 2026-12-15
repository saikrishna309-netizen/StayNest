package com.staynest.auth.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.text.NumberFormat;
import java.time.Duration;
import java.util.Locale;

@Service
public class WhatsAppService {

    private static final Logger log = LoggerFactory.getLogger(WhatsAppService.class);

    @Value("${staynest.whatsapp.provider:meta}")
    private String provider;

    @Value("${staynest.whatsapp.meta.phone-number-id:}")
    private String metaPhoneNumberId;

    @Value("${staynest.whatsapp.meta.access-token:}")
    private String metaAccessToken;

    @Value("${staynest.whatsapp.meta.otp-template:staynests_otp}")
    private String metaOtpTemplate;

    @Value("${staynest.whatsapp.meta.reminder-template:staynests_due_reminder}")
    private String metaReminderTemplate;

    @Value("${staynest.whatsapp.meta.language:en}")
    private String metaLanguage;

    @Value("${staynest.whatsapp.ultramsg.instance-id:}")
    private String ultraMsgInstanceId;

    @Value("${staynest.whatsapp.ultramsg.token:}")
    private String ultraMsgToken;

    @Value("${staynest.whatsapp.greenapi.id-instance:}")
    private String greenApiIdInstance;

    @Value("${staynest.whatsapp.greenapi.api-token-instance:}")
    private String greenApiTokenInstance;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    public record WhatsAppResult(boolean success, String message) {}

    /**
     * Sends automated WhatsApp OTP to the customer's phone number.
     * Supports UltraMsg and Green-API gateways.
     *
     * @param phone 10-digit Indian phone number
     * @param otp 6-digit verification code
     * @return WhatsAppResult containing delivery status
     */
    public WhatsAppResult sendOtp(String phone, String otp) {
        String cleanPhone = normalizePhone(phone);

        String message = String.format(
                "Hello! Your StayNests verification code is: *%s*\n\n" +
                "Use this OTP to verify your mobile number and hold your bed. Valid for 10 minutes.\n\n" +
                "— *StayNests PG Living*",
                otp
        );

        // 1. Meta WhatsApp Cloud API (Official Direct, ~₹0.115/msg)
        if (isMetaConfigured()) {
            WhatsAppResult tplRes = sendViaMetaOtpTemplate(cleanPhone, otp, true);
            if (tplRes.success()) return tplRes;
            WhatsAppResult bodyOnlyRes = sendViaMetaOtpTemplate(cleanPhone, otp, false);
            if (bodyOnlyRes.success()) return bodyOnlyRes;
            return sendViaMetaText(cleanPhone, message);
        }

        // 2. Fallback gateways (UltraMsg / Green-API)
        return dispatchFallbackText(cleanPhone, message);
    }

    /**
     * Sends a rent/due reminder via the approved Meta Utility template
     * (`staynests_due_reminder`: Hello {{1}}, your StayNests PG rent reminder for {{2}} is Rs. {{3}}...),
     * falling back to free-form text inside active 24h sessions or configured fallback gateways.
     */
    public WhatsAppResult sendDueReminder(
            String phone,
            String tenantName,
            String periodOrProperty,
            long dueAmountRupees,
            String fallbackMessage) {
        String cleanPhone = normalizePhone(phone);
        if (isMetaConfigured()) {
            String safeName = sanitizeTemplateParam(tenantName, "Resident", 80);
            String safeContext = sanitizeTemplateParam(periodOrProperty, "your StayNests PG stay", 160);
            String safeAmount = formatRupees(Math.max(0L, dueAmountRupees));

            WhatsAppResult tplRes = sendViaMetaDueReminderTemplate(cleanPhone, safeName, safeContext, safeAmount);
            if (tplRes.success()) return tplRes;

            if (fallbackMessage != null && !fallbackMessage.isBlank()) {
                WhatsAppResult textRes = sendViaMetaText(cleanPhone, fallbackMessage);
                if (textRes.success()) return textRes;
            }
            return tplRes;
        }
        return dispatchFallbackText(cleanPhone, fallbackMessage);
    }

    /**
     * Sends a custom text message (e.g. rent due reminder) directly via configured WhatsApp gateway.
     */
    public WhatsAppResult sendCustomMessage(String phone, String message) {
        String cleanPhone = normalizePhone(phone);
        if (isMetaConfigured()) {
            return sendViaMetaText(cleanPhone, message);
        }
        return dispatchFallbackText(cleanPhone, message);
    }

    /**
     * Sends welcome message after successful verification / registration.
     */
    public WhatsAppResult sendWelcomeMessage(String phone, String fullName) {
        String cleanPhone = normalizePhone(phone);

        String displayName = (fullName != null && !fullName.trim().isEmpty()) ? fullName.trim() : "Resident";
        String message = String.format(
                "🎉 *Welcome to StayNests, %s!* 🏡\n\n" +
                "Your account has been successfully verified!\n\n" +
                "You can now:\n" +
                "• Explore verified PGs with photos & transparent rent\n" +
                "• Lock & hold any vacant bed for 15 minutes\n" +
                "• Manage your monthly stays, rent receipts & dues\n\n" +
                "— *Team StayNests*",
                displayName
        );

        return sendCustomMessage(cleanPhone, message);
    }

    /**
     * Sends automated Bed Hold Confirmation on WhatsApp.
     */
    public WhatsAppResult sendBedHoldConfirmation(String phone, String customerName, String bedLabel, String roomNumber, String propertyName) {
        String cleanPhone = normalizePhone(phone);

        String message = String.format(
                "🛏️ *Bed Hold Confirmed!* 🔒\n\n" +
                "Hello %s,\n\n" +
                "Your bed reservation has been locked for *15 minutes*:\n" +
                "• *Property*: %s\n" +
                "• *Room*: Room %s\n" +
                "• *Bed*: %s\n\n" +
                "The PG Owner has been notified and will contact you shortly to confirm your check-in.\n\n" +
                "— *StayNests PG Living*",
                customerName != null ? customerName : "Resident",
                propertyName != null ? propertyName : "StayNests PG",
                roomNumber != null ? roomNumber : "101",
                bedLabel != null ? bedLabel : "Bed 1"
        );

        return sendCustomMessage(cleanPhone, message);
    }

    private WhatsAppResult dispatchFallbackText(String cleanPhone, String message) {
        if (ultraMsgInstanceId != null && !ultraMsgInstanceId.trim().isEmpty()
                && ultraMsgToken != null && !ultraMsgToken.trim().isEmpty()) {
            return sendViaUltraMsg(cleanPhone, message);
        }
        if (greenApiIdInstance != null && !greenApiIdInstance.trim().isEmpty()
                && greenApiTokenInstance != null && !greenApiTokenInstance.trim().isEmpty()) {
            return sendViaGreenApi(cleanPhone, message);
        }
        log.info("No external WhatsApp Gateway credentials configured yet. Target: +{}", cleanPhone);
        return new WhatsAppResult(false, "WhatsApp Gateway awaiting credentials configuration");
    }

    private boolean isMetaConfigured() {
        return metaPhoneNumberId != null && !metaPhoneNumberId.isBlank()
                && metaAccessToken != null && !metaAccessToken.isBlank();
    }

    private static String normalizePhone(String phone) {
        String cleanPhone = phone == null ? "" : phone.replaceAll("[^0-9]", "");
        if (cleanPhone.length() == 11 && cleanPhone.startsWith("0")) {
            cleanPhone = cleanPhone.substring(1);
        }
        if (cleanPhone.length() == 10) {
            cleanPhone = "91" + cleanPhone;
        }
        return cleanPhone;
    }

    private static String escapeJson(String value) {
        if (value == null) return "";
        return value
                .replace("\\", "\\\\")
                .replace("\"", "\\\"")
                .replace("\r", "")
                .replace("\n", "\\n")
                .replace("\t", " ");
    }

    private static String sanitizeTemplateParam(String value, String fallback, int maxLen) {
        if (value == null) return fallback;
        String cleaned = value
                .replaceAll("[\\r\\n\\t]+", " ")
                .replaceAll("\\s{2,}", " ")
                .trim();
        if (cleaned.isEmpty()) return fallback;
        if (cleaned.length() > maxLen) {
            cleaned = cleaned.substring(0, maxLen).trim();
        }
        return cleaned;
    }

    private static String formatRupees(long amount) {
        return NumberFormat.getIntegerInstance(Locale.forLanguageTag("en-IN")).format(amount);
    }

    private WhatsAppResult sendViaMetaOtpTemplate(String phoneWithCountry, String otp, boolean includeButton) {
        try {
            String url = String.format("https://graph.facebook.com/v21.0/%s/messages", metaPhoneNumberId.trim());
            String safeOtp = escapeJson(sanitizeTemplateParam(otp, "", 20));
            String components = includeButton
                    ? String.format("[{\"type\":\"body\",\"parameters\":[{\"type\":\"text\",\"text\":\"%s\"}]},{\"type\":\"button\",\"sub_type\":\"url\",\"index\":\"0\",\"parameters\":[{\"type\":\"text\",\"text\":\"%s\"}]}]", safeOtp, safeOtp)
                    : String.format("[{\"type\":\"body\",\"parameters\":[{\"type\":\"text\",\"text\":\"%s\"}]}]", safeOtp);
            String payload = String.format(
                    "{\"messaging_product\":\"whatsapp\",\"to\":\"%s\",\"type\":\"template\",\"template\":{\"name\":\"%s\",\"language\":{\"code\":\"%s\"},\"components\":%s}}",
                    escapeJson(phoneWithCountry), escapeJson(metaOtpTemplate.trim()), escapeJson(metaLanguage.trim()), components
            );
            return postMetaGraph(url, payload, includeButton ? "otp-template" : "otp-template-body");
        } catch (Exception e) {
            return new WhatsAppResult(false, "Meta OTP template error: " + e.getMessage());
        }
    }

    private WhatsAppResult sendViaMetaDueReminderTemplate(
            String phoneWithCountry,
            String tenantName,
            String periodOrProperty,
            String amountText) {
        try {
            String url = String.format("https://graph.facebook.com/v21.0/%s/messages", metaPhoneNumberId.trim());
            String components = String.format(
                    "[{\"type\":\"body\",\"parameters\":[{\"type\":\"text\",\"text\":\"%s\"},{\"type\":\"text\",\"text\":\"%s\"},{\"type\":\"text\",\"text\":\"%s\"}]}]",
                    escapeJson(tenantName),
                    escapeJson(periodOrProperty),
                    escapeJson(amountText)
            );
            String payload = String.format(
                    "{\"messaging_product\":\"whatsapp\",\"to\":\"%s\",\"type\":\"template\",\"template\":{\"name\":\"%s\",\"language\":{\"code\":\"%s\"},\"components\":%s}}",
                    escapeJson(phoneWithCountry), escapeJson(metaReminderTemplate.trim()), escapeJson(metaLanguage.trim()), components
            );
            return postMetaGraph(url, payload, "due-reminder-template");
        } catch (Exception e) {
            return new WhatsAppResult(false, "Meta due reminder template error: " + e.getMessage());
        }
    }

    public WhatsAppResult sendViaMetaText(String phoneWithCountry, String message) {
        try {
            String url = String.format("https://graph.facebook.com/v21.0/%s/messages", metaPhoneNumberId.trim());
            String safeText = escapeJson(message);
            String payload = String.format(
                    "{\"messaging_product\":\"whatsapp\",\"recipient_type\":\"individual\",\"to\":\"%s\",\"type\":\"text\",\"text\":{\"preview_url\":false,\"body\":\"%s\"}}",
                    escapeJson(phoneWithCountry), safeText
            );
            return postMetaGraph(url, payload, "text");
        } catch (Exception e) {
            return new WhatsAppResult(false, "Meta text error: " + e.getMessage());
        }
    }

    private WhatsAppResult postMetaGraph(String url, String payload, String mode) throws Exception {
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .header("Authorization", "Bearer " + metaAccessToken.trim())
                .header("Content-Type", "application/json")
                .timeout(Duration.ofSeconds(10))
                .POST(HttpRequest.BodyPublishers.ofString(payload))
                .build();

        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        String respBody = response.body() != null ? response.body() : "";
        log.info("Meta WhatsApp ({}) response status={} body={}", mode, response.statusCode(), respBody);

        if (response.statusCode() >= 200 && response.statusCode() < 300 && respBody.contains("\"messages\"")) {
            return new WhatsAppResult(true, "Delivered via Meta WhatsApp Cloud API");
        }
        return new WhatsAppResult(false, "Meta WhatsApp error (" + response.statusCode() + "): " + respBody);
    }

    private WhatsAppResult sendViaUltraMsg(String phoneWithCountry, String message) {
        try {
            String url = String.format("https://api.ultramsg.com/%s/messages/chat", ultraMsgInstanceId.trim());

            String formData = String.format(
                    "token=%s&to=%s&body=%s",
                    URLEncoder.encode(ultraMsgToken.trim(), StandardCharsets.UTF_8),
                    URLEncoder.encode(phoneWithCountry, StandardCharsets.UTF_8),
                    URLEncoder.encode(message, StandardCharsets.UTF_8)
            );

            log.info("Sending automated WhatsApp OTP via UltraMsg to +{}", phoneWithCountry);

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .timeout(Duration.ofSeconds(15))
                    .POST(HttpRequest.BodyPublishers.ofString(formData))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            String responseBody = response.body() != null ? response.body() : "";

            log.info("UltraMsg response for +{}: status={}, body={}", phoneWithCountry, response.statusCode(), responseBody);

            if (response.statusCode() == 200 && responseBody.contains("\"sent\":\"true\"")) {
                return new WhatsAppResult(true, "WhatsApp message sent successfully");
            }

            return new WhatsAppResult(false, "UltraMsg response: " + responseBody);
        } catch (Exception e) {
            log.error("Failed to deliver WhatsApp via UltraMsg to +{}: {}", phoneWithCountry, e.getMessage(), e);
            return new WhatsAppResult(false, "UltraMsg connection error: " + e.getMessage());
        }
    }

    private WhatsAppResult sendViaGreenApi(String phoneWithCountry, String message) {
        try {
            String url = String.format(
                    "https://api.green-api.com/waInstance%s/sendMessage/%s",
                    greenApiIdInstance.trim(),
                    greenApiTokenInstance.trim()
            );

            String jsonPayload = String.format(
                    "{\"chatId\":\"%s@c.us\",\"message\":\"%s\"}",
                    phoneWithCountry,
                    message.replace("\"", "\\\"").replace("\n", "\\n")
            );

            log.info("Sending automated WhatsApp OTP via Green-API to +{}", phoneWithCountry);

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .header("Content-Type", "application/json")
                    .timeout(Duration.ofSeconds(15))
                    .POST(HttpRequest.BodyPublishers.ofString(jsonPayload))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            String responseBody = response.body() != null ? response.body() : "";

            log.info("Green-API response for +{}: status={}, body={}", phoneWithCountry, response.statusCode(), responseBody);

            if (response.statusCode() == 200 && responseBody.contains("\"idMessage\"")) {
                return new WhatsAppResult(true, "WhatsApp message sent successfully via Green-API");
            }

            return new WhatsAppResult(false, "Green-API response: " + responseBody);
        } catch (Exception e) {
            log.error("Failed to deliver WhatsApp via Green-API to +{}: {}", phoneWithCountry, e.getMessage(), e);
            return new WhatsAppResult(false, "Green-API connection error: " + e.getMessage());
        }
    }
}
