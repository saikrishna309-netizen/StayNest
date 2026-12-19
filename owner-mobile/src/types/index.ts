export interface User {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: string;
  status: string;
  isProfileComplete?: boolean;
}

export interface Bed {
  id: string;
  roomId: string;
  propertyId?: string;
  bedLabel: string;
  status: 'AVAILABLE' | 'OCCUPIED' | 'MAINTENANCE' | 'RESERVED';
  photo?: string;
}

export interface Room {
  id: string;
  propertyId: string;
  roomNumber: string;
  sharingType: string;
  capacity: number;
  floorNumber: number;
  rentMonthlyPaise: number;
  depositPaise: number;
  status: string;
  beds?: Bed[];
}

export interface Property {
  id: string;
  ownerId?: string;
  name: string;
  propertyType: string;
  genderPolicy: string;
  cityName?: string;
  localityName?: string;
  addressLine: string;
  pincode?: string;
  latitude?: number | null;
  longitude?: number | null;
  googleMapsUrl?: string;
  primaryPhotoUrl?: string;
  photos?: string[];
  startingPricePaise?: number;
  foodIncluded: boolean;
  approvalStatus?: string;
  published?: boolean;
  status?: string;
  amenities?: string[];
  rules?: string;
  noticePeriodDays?: number;
  depositMonths?: number;
  rooms?: Room[];
}

export interface Tenant {
  id: string;
  ownerId?: string;
  fullName: string;
  phone: string;
  email?: string;
  emergencyContact?: string;
  idProofType?: string;
  idProofNumber?: string;
  idProof?: string;
  fatherName?: string;
  alternatePhone?: string;
  aadhaarFrontPhoto?: string;
  aadhaarBackPhoto?: string;
  aadhaarVerified?: boolean;
  kycStatus?: 'VERIFIED' | 'PENDING' | 'REJECTED';
  active?: boolean;
  status?: string;
  propertyId?: string;
  propertyName?: string;
  floorNumber?: number;
  roomId?: string;
  roomNumber?: string;
  sharingType?: string;
  bedId?: string;
  bedLabel?: string;
  monthlyRentPaise?: number;
  securityDepositPaise?: number;
  expectedDepositPaise?: number;
  depositPaidPaise?: number;
  depositDuePaise?: number;
  checkIn?: string;
  checkOut?: string;
  stayStatus?: 'ACTIVE' | 'TERMINATED' | 'COMPLETED';
  rentStatus?: 'PAID' | 'DUE' | 'OVERDUE' | 'PARTIALLY_PAID';
  rentDueDate?: string;
  rentCycle?: string;
  outstandingPaise?: number;
  electricityBillPaise?: number;
  electricityPaidPaise?: number;
  electricityDuePaise?: number;
  createdAt?: string;
}

export interface TenantStay {
  id: string;
  tenantId: string;
  bedId: string;
  propertyId: string;
  checkIn: string;
  checkOut?: string;
  monthlyRentPaise: number;
  depositPaise: number;
  status: 'ACTIVE' | 'TERMINATED';
}

export interface RentInvoice {
  id: string;
  invoiceNumber: string;
  tenantName: string;
  propertyName: string;
  periodMonth?: number;
  periodYear?: number;
  billingMonth?: string;
  dueDate?: string;
  createdAt?: string;
  totalAmountPaise: number;
  paidAmountPaise: number;
  status: 'PAID' | 'PENDING' | 'OVERDUE';
}

export interface Expense {
  id: string;
  title?: string;
  notes?: string;
  amountPaise: number;
  category: string;
  date?: string;
  expenseDate?: string;
  createdAt?: string;
  transactionDate?: string;
  paidTo?: string;
  propertyId?: string;
}

export interface ResidentEnquiry {
  id: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  propertyId: string;
  propertyName: string;
  roomId: string;
  roomNumber: string;
  bedId: string;
  bedLabel: string;
  monthlyRentPaise: number;
  depositPaise: number;
  checkInDate: string;
  status: 'PENDING_HOLD' | 'HOLD' | 'CONFIRMED' | 'REJECTED' | 'EXPIRED';
  holdExpiresAt: string;
  notes?: string;
  createdAt: string;
}

export interface MaintenanceIssue {
  id: string;
  propertyId: string;
  propertyName: string;
  roomNumber?: string;
  issueCategory: 'ELECTRICAL' | 'PLUMBING' | 'APPLIANCES' | 'INTERNET' | 'HOUSEKEEPING' | 'OTHER';
  selectedOption: string;
  description?: string;
  photos?: string[];
  handledBy?: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  reportedDate: string;
  resolvedDate?: string;
}

export interface DailyFoodMenu {
  breakfast: string;
  lunch: string;
  snacks: string;
  dinner: string;
}

export interface VisitorEntry {
  id: string;
  propertyId: string;
  propertyName?: string;
  visitorName: string;
  visitorPhone: string;
  tenantId?: string;
  tenantName: string;
  roomNumber?: string;
  purpose: string;
  personCount: number;
  vehicleNumber?: string;
  checkInTime: string;
  checkOutTime?: string;
  status: 'INSIDE' | 'CHECKED_OUT';
  notes?: string;
}

export interface RentalAgreementData {
  agreementNumber: string;
  propertyId: string;
  propertyName: string;
  propertyAddress: string;
  propertyType: string;
  ownerName: string;
  ownerPhone: string;
  tenantName: string;
  tenantPhone: string;
  tenantAadhaar?: string;
  roomNumber: string;
  bedLabel?: string;
  startDate: string;
  tenureMonths: number;
  monthlyRentPaise: number;
  depositPaise: number;
  noticePeriodDays: number;
  rules?: string[];
  createdAt: string;
}

export interface PaymentReceiptData {
  receiptNumber: string;
  paymentId?: string;
  tenantName: string;
  tenantPhone: string;
  propertyName: string;
  roomNumber?: string;
  amountPaise: number;
  paymentMethod: string;
  paymentDate: string;
  rentMonth: string;
  outstandingBalancePaise: number;
  ownerName?: string;
  ownerPhone?: string;
}

export interface MealSkipRecord {
  id: string;
  tenantId: string;
  tenantName: string;
  propertyId: string;
  date: string; // YYYY-MM-DD
  meals: ('BREAKFAST' | 'LUNCH' | 'SNACKS' | 'DINNER')[];
  reason?: string;
}

