package com.staynest.auth.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

@Service
public class SmsService {

    private static final Logger log = LoggerFactory.getLogger(SmsService.class);

    @Value("${staynest.sms.fast2sms.api-key:qseD4buVIZcIcceLLXOil10MRhiH7BcTfz4pfDrA95x6bHh0zYirXCvs6BYNV8qce04ATbqohB4HZleb}")
    private String apiKey;

    @Value("${staynest.sms.fast2sms.sender-id:}")
    private String dltSenderId;

    @Value("${staynest.sms.fast2sms.otp-template-id:}")
    private String dltOtpTemplateId;

    @Value("${staynest.sms.fast2sms.reminder-template-id:}")
    private String dltReminderTemplateId;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    public record SmsResult(boolean success, String message) {}

    /**
     * Dispatches real 6-digit OTP SMS via Fast2SMS to an Indian mobile number.
     * Tries route=otp, falls back to route=q if needed.
     *
     * @param phone 10-digit mobile number
     * @param otp 6-digit OTP
     * @return SmsResult containing success status and gateway message
     */
    public SmsResult sendOtpSms(String phone, String otp) {
        if (apiKey == null || apiKey.trim().isEmpty() || "none".equalsIgnoreCase(apiKey)) {
            log.warn("Fast2SMS API key is not configured, skipping SMS dispatch for {}", phone);
            return new SmsResult(false, "Fast2SMS API key not configured");
        }

        try {
            // Fast2SMS expects clean 10-digit number
            String cleanPhone = phone.replaceAll("[^0-9]", "");
            if (cleanPhone.length() > 10) {
                cleanPhone = cleanPhone.substring(cleanPhone.length() - 10);
            }

            // 1. Prefer DLT route (route=dlt, ~₹0.25/SMS) when Sender ID & OTP Template ID are configured
            if (dltSenderId != null && !dltSenderId.isBlank()
                    && dltOtpTemplateId != null && !dltOtpTemplateId.isBlank()) {
                String dltPayload = String.format(
                        "{\"route\":\"dlt\",\"sender_id\":\"%s\",\"message\":\"%s\",\"variables_values\":\"%s\",\"flash\":0,\"numbers\":\"%s\"}",
                        dltSenderId.trim(), dltOtpTemplateId.trim(), otp, cleanPhone
                );
                SmsResult dltResult = postFast2Sms(cleanPhone, dltPayload, "dlt");
                if (dltResult.success()) {
                    return dltResult;
                }
            }

            // 2. Try Fast2SMS dedicated OTP route (route=otp, ~₹0.25/SMS once website is verified)
            String otpRoutePayload = String.format(
                    "{\"route\":\"otp\",\"variables_values\":\"%s\",\"numbers\":\"%s\"}",
                    otp, cleanPhone
            );
            SmsResult otpResult = postFast2Sms(cleanPhone, otpRoutePayload, "otp");
            if (otpResult.success()) {
                return otpResult;
            }

            // 3. Fallback to Quick SMS route (route=q)
            String quickRoutePayload = String.format(
                    "{\"route\":\"q\",\"message\":\"Your StayNests verification code is %s. Valid for 5 minutes.\",\"language\":\"english\",\"numbers\":\"%s\"}",
                    otp, cleanPhone
            );
            return postFast2Sms(cleanPhone, quickRoutePayload, "q");
        } catch (Exception e) {
            log.error("Failed to deliver OTP SMS via Fast2SMS to {}: {}", phone, e.getMessage(), e);
            return new SmsResult(false, "Connection error: " + e.getMessage());
        }
    }

    /**
     * Dispatches a custom transactional/reminder SMS via Fast2SMS (company account).
     */
    public SmsResult sendCustomSms(String phone, String message) {
        if (apiKey == null || apiKey.trim().isEmpty() || "none".equalsIgnoreCase(apiKey)) {
            log.warn("Fast2SMS API key is not configured, skipping custom SMS for {}", phone);
            return new SmsResult(false, "Fast2SMS API key not configured");
        }
        try {
            String cleanPhone = phone.replaceAll("[^0-9]", "");
            if (cleanPhone.length() > 10) {
                cleanPhone = cleanPhone.substring(cleanPhone.length() - 10);
            }
            if (cleanPhone.length() != 10) {
                return new SmsResult(false, "Invalid 10-digit mobile number");
            }

            if (dltSenderId != null && !dltSenderId.isBlank()
                    && dltReminderTemplateId != null && !dltReminderTemplateId.isBlank()) {
                String safeVars = (message == null ? "" : message)
                        .replace("\\", "\\\\")
                        .replace("\"", "\\\"")
                        .replace("\r", "")
                        .replace("\n", " ");
                String dltPayload = String.format(
                        "{\"route\":\"dlt\",\"sender_id\":\"%s\",\"message\":\"%s\",\"variables_values\":\"%s\",\"flash\":0,\"numbers\":\"%s\"}",
                        dltSenderId.trim(), dltReminderTemplateId.trim(), safeVars, cleanPhone
                );
                SmsResult dltRes = postFast2Sms(cleanPhone, dltPayload, "dlt-reminder");
                if (dltRes.success()) {
                    return dltRes;
                }
            }

            String safeMessage = (message == null ? "" : message)
                    .replace("\\", "\\\\")
                    .replace("\"", "\\\"")
                    .replace("\r", "")
                    .replace("\n", " ");
            String payload = String.format(
                    "{\"route\":\"q\",\"message\":\"%s\",\"language\":\"english\",\"numbers\":\"%s\"}",
                    safeMessage, cleanPhone
            );
            return postFast2Sms(cleanPhone, payload, "q-reminder");
        } catch (Exception e) {
            log.error("Failed to deliver custom SMS via Fast2SMS to {}: {}", phone, e.getMessage(), e);
            return new SmsResult(false, "Connection error: " + e.getMessage());
        }
    }

    private SmsResult postFast2Sms(String cleanPhone, String jsonPayload, String routeName) throws Exception {
        log.info("Sending OTP SMS via Fast2SMS (route={}) to +91 {}", routeName, cleanPhone);

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create("https://www.fast2sms.com/dev/bulkV2"))
                .header("authorization", apiKey)
                .header("Content-Type", "application/json")
                .timeout(Duration.ofSeconds(8))
                .POST(HttpRequest.BodyPublishers.ofString(jsonPayload))
                .build();

        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        String responseBody = response.body() != null ? response.body() : "";

        log.info("Fast2SMS (route={}) response for +91 {}: status={}, body={}", routeName, cleanPhone, response.statusCode(), responseBody);

        if (response.statusCode() == 200 && responseBody.contains("\"return\":true")) {
            return new SmsResult(true, "SMS delivered successfully");
        }

        String gatewayMessage = "Gateway rejected with status " + response.statusCode();
        if (responseBody.contains("\"message\":\"")) {
            int start = responseBody.indexOf("\"message\":\"") + 11;
            int end = responseBody.indexOf("\"", start);
            if (end > start) {
                gatewayMessage = responseBody.substring(start, end);
            }
        }
        return new SmsResult(false, gatewayMessage);
    }
}
