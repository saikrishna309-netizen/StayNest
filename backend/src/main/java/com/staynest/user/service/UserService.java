package com.staynest.user.service;

import com.staynest.common.exception.ConflictException;
import com.staynest.common.exception.ResourceNotFoundException;
import com.staynest.owner.entity.OwnerProfile;
import com.staynest.owner.repository.OwnerProfileRepository;
import com.staynest.user.dto.UpdateUserRequest;
import com.staynest.user.dto.UserProfileResponse;
import com.staynest.user.entity.User;
import com.staynest.user.entity.UserStatus;
import com.staynest.user.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final OwnerProfileRepository ownerProfileRepository;

    public UserService(UserRepository userRepository, OwnerProfileRepository ownerProfileRepository) {
        this.userRepository = userRepository;
        this.ownerProfileRepository = ownerProfileRepository;
    }

    @Transactional(readOnly = true)
    public UserProfileResponse getProfile(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", userId));
        return UserProfileResponse.from(user);
    }

    @Transactional
    public UserProfileResponse updateProfile(UUID userId, UpdateUserRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", userId));

        if (request.getFullName() != null && !request.getFullName().isBlank()) {
            user.setFullName(request.getFullName().trim());
        }

        if (request.getEmail() != null && !request.getEmail().isBlank() && !request.getEmail().equalsIgnoreCase(user.getEmail())) {
            String newEmail = request.getEmail().trim().toLowerCase();
            java.util.Optional<User> existingEmailUser = userRepository.findByEmail(newEmail);
            if (existingEmailUser.isPresent() && !existingEmailUser.get().getId().equals(user.getId())) {
                User conflictUser = existingEmailUser.get();
                if (conflictUser.getStatus() == UserStatus.SUSPENDED) {
                    String shortId = conflictUser.getId().toString().replace("-", "").substring(0, 12);
                    conflictUser.setEmail("deleted_" + shortId + "@deleted.staynests.com");
                    if (conflictUser.getPhone() != null && !conflictUser.getPhone().startsWith("del_")) {
                        conflictUser.setPhone("del_" + shortId);
                    }
                    userRepository.saveAndFlush(conflictUser);
                } else {
                    throw new ConflictException("EMAIL_ALREADY_EXISTS", "Email address is already in use by another account");
                }
            }
            user.setEmail(newEmail);
        }

        if (request.getPhone() != null && !request.getPhone().isBlank() && !request.getPhone().equals(user.getPhone())) {
            String newPhone = request.getPhone().trim();
            java.util.Optional<User> existingPhoneUser = userRepository.findByPhone(newPhone);
            if (existingPhoneUser.isPresent() && !existingPhoneUser.get().getId().equals(user.getId())) {
                User conflictUser = existingPhoneUser.get();
                if (conflictUser.getStatus() == UserStatus.SUSPENDED) {
                    String shortId = conflictUser.getId().toString().replace("-", "").substring(0, 12);
                    conflictUser.setPhone("del_" + shortId);
                    if (conflictUser.getEmail() != null && !conflictUser.getEmail().startsWith("deleted_")) {
                        conflictUser.setEmail("deleted_" + shortId + "@deleted.staynests.com");
                    }
                    userRepository.saveAndFlush(conflictUser);
                } else {
                    throw new ConflictException("PHONE_ALREADY_EXISTS", "Phone number is already registered with another account");
                }
            }
            user.setPhone(newPhone);
            user.setPhoneVerified(false);
        }

        if (request.getIsProfileComplete() != null) {
            user.setProfileComplete(request.getIsProfileComplete());
        } else if (user.getFullName() != null && !user.getFullName().isBlank() && !"PG Owner".equals(user.getFullName())) {
            user.setProfileComplete(true);
        }

        final User savedUser = userRepository.save(user);

        if (request.getUpiId() != null && !request.getUpiId().isBlank()) {
            String trimmedUpi = request.getUpiId().trim();
            OwnerProfile profile = ownerProfileRepository.findByUserId(userId)
                    .orElseGet(() -> new OwnerProfile(userId, savedUser.getFullName()));
            profile.setPayoutUpi(trimmedUpi);
            ownerProfileRepository.save(profile);
        }

        return UserProfileResponse.from(savedUser);
    }

    @Transactional
    public void deleteAccount(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", userId));
        String shortId = userId.toString().replace("-", "").substring(0, 12);
        user.setFullName("Deleted User");
        user.setEmail("deleted_" + shortId + "@deleted.staynests.com");
        user.setPhone("del_" + shortId);
        user.setPhoneOtp(null);
        user.setEmailVerificationToken(null);
        user.setPasswordResetToken(null);
        user.setPhoneVerified(false);
        user.setEmailVerified(false);
        user.setProfileComplete(false);
        user.setStatus(UserStatus.SUSPENDED);
        userRepository.save(user);
    }
}

