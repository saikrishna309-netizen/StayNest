package com.staynest.tenant.dto;

public class UpdateTenantRequest {
    private String fullName;
    private String phone;
    private String email;
    private String emergencyContact;
    private String idProofType;
    private String idProofNumber;
    private String fatherName;
    private String alternatePhone;
    private String aadhaarFrontPhoto;
    private String aadhaarBackPhoto;
    private Boolean aadhaarVerified;
    private Boolean active;
    private Long monthlyRentPaise;

    public UpdateTenantRequest() {
    }

    public String getFullName() {
        return fullName;
    }

    public void setFullName(String fullName) {
        this.fullName = fullName;
    }

    public String getPhone() {
        return phone;
    }

    public void setPhone(String phone) {
        this.phone = phone;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getEmergencyContact() {
        return emergencyContact;
    }

    public void setEmergencyContact(String emergencyContact) {
        this.emergencyContact = emergencyContact;
    }

    public String getIdProofType() {
        return idProofType;
    }

    public void setIdProofType(String idProofType) {
        this.idProofType = idProofType;
    }

    public String getIdProofNumber() {
        return idProofNumber;
    }

    public void setIdProofNumber(String idProofNumber) {
        this.idProofNumber = idProofNumber;
    }

    public Boolean getActive() {
        return active;
    }

    public void setActive(Boolean active) {
        this.active = active;
    }

    public Long getMonthlyRentPaise() {
        return monthlyRentPaise;
    }

    public void setMonthlyRentPaise(Long monthlyRentPaise) {
        this.monthlyRentPaise = monthlyRentPaise;
    }

    public String getFatherName() {
        return fatherName;
    }

    public void setFatherName(String fatherName) {
        this.fatherName = fatherName;
    }

    public String getAlternatePhone() {
        return alternatePhone;
    }

    public void setAlternatePhone(String alternatePhone) {
        this.alternatePhone = alternatePhone;
    }

    public String getAadhaarFrontPhoto() {
        return aadhaarFrontPhoto;
    }

    public void setAadhaarFrontPhoto(String aadhaarFrontPhoto) {
        this.aadhaarFrontPhoto = aadhaarFrontPhoto;
    }

    public String getAadhaarBackPhoto() {
        return aadhaarBackPhoto;
    }

    public void setAadhaarBackPhoto(String aadhaarBackPhoto) {
        this.aadhaarBackPhoto = aadhaarBackPhoto;
    }

    public Boolean getAadhaarVerified() {
        return aadhaarVerified;
    }

    public void setAadhaarVerified(Boolean aadhaarVerified) {
        this.aadhaarVerified = aadhaarVerified;
    }
}

