// ============================================================================
// StayNests Single Source of Truth Financial & Occupancy Service
// Eliminates hardcoded values and guarantees 100% mathematical consistency
// across Dashboard, Tenant Management, Room Management, and Financials.
// ============================================================================

import { Tenant, Room, RentInvoice, Expense } from '../types';
import { FloorItem } from './propertyDataService';
import { MonthlyBillRecord } from './monthlyBillService';

export interface FixedMonthlyBill {
  id: string;
  title: string;
  category: string;
  monthlyAmount: number;
  icon: string;
  isPaidThisMonth: boolean;
  dueDate: string;
}

export interface MonthlyPnlRecord {
  id: string;
  month: string; // e.g. 'Nov 2026'
  short: string; // e.g. 'Nov'
  year: string; // e.g. '2026'
  monthKey?: string; // e.g. '2026-11'
  revenue: number;
  expense: number;
  profit: number;
  isGain: boolean;
  notes?: string;
  isCustom?: boolean;
}

export interface OccupancyMetrics {
  totalBeds: number;
  occupiedBeds: number;
  emptyBeds: number;
  occupancyRate: number;
}

export interface CollectionMetrics {
  expectedRent: number;
  collectedRent: number;
  pendingDue: number;
  collectionRate: number;
  rentDueCount: number;
  activeTenantsCount: number;
}

export interface ExpenseAndProfitMetrics {
  totalMandatoryCost: number;
  paidMandatoryBills: number;
  pendingMandatoryBills: number;
  loggedVariableExpenses: number;
  totalExpenses: number;
  netProfit: number;
}

export interface PeriodPnlMetrics {
  netPeriodSurplus: number;
  avgMonthlyProfit: number;
}

/**
 * Format currency safely using Indian numbering system (en-IN).
 */
export const formatINR = (amount: number): string => {
  const safeVal = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `₹${Math.abs(safeVal).toLocaleString('en-IN')}`;
};

/**
 * Compute occupancy metrics from rooms/floors and active tenants.
 * Total Beds = sum of beds across all active rooms.
 * Occupied Beds = count of active tenants assigned to beds.
 * Empty Beds = Total Beds - Occupied Beds.
 */
export const computeOccupancyMetrics = (
  roomsOrFloors: Array<Room | FloorItem>,
  activeTenants: Tenant[]
): OccupancyMetrics => {
  let totalBeds = 0;
  let bedOccupiedCount = 0;

  const activeAssignedTenants = activeTenants.filter(
    (t) =>
      t.active !== false &&
      t.stayStatus !== 'TERMINATED' &&
      Boolean(t.bedId || t.roomId || t.roomNumber)
  );
  const occupiedBedIds = new Set(
    activeAssignedTenants.map((t) => t.bedId).filter(Boolean) as string[]
  );
  const occupiedRoomBedKeys = new Set(
    activeAssignedTenants
      .filter((t) => t.roomNumber && t.bedLabel)
      .map((t) => `${String(t.roomNumber).trim()}-${String(t.bedLabel).trim().toLowerCase()}`)
  );

  const countRoom = (r: any) => {
    if (Array.isArray(r.beds) && r.beds.length > 0) {
      totalBeds += r.beds.length;
      bedOccupiedCount += r.beds.filter((b: any) => {
        if (b.status === 'OCCUPIED' || occupiedBedIds.has(b.id)) return true;
        const key = `${String(r.roomNumber || '').trim()}-${String(b.bedLabel || '').trim().toLowerCase()}`;
        return occupiedRoomBedKeys.has(key);
      }).length;
    } else {
      totalBeds += r.capacity || 0;
    }
  };

  roomsOrFloors.forEach((item: any) => {
    if (Array.isArray(item.rooms)) {
      item.rooms.forEach(countRoom);
    } else {
      countRoom(item);
    }
  });

  const occupiedBeds =
    totalBeds === 0
      ? 0
      : Math.min(totalBeds, Math.max(bedOccupiedCount, activeAssignedTenants.length));
  const emptyBeds = Math.max(0, totalBeds - occupiedBeds);
  const occupancyRate =
    totalBeds === 0 ? 0 : Math.min(100, Math.round((occupiedBeds / totalBeds) * 100));

  return {
    totalBeds,
    occupiedBeds,
    emptyBeds,
    occupancyRate,
  };
};

export const getTenantDepositDueRupees = (t: any): number => {
  if (!t) return 0;
  if (typeof t.depositDuePaise === 'number') {
    return Math.max(0, Math.round(t.depositDuePaise / 100));
  }
  const expPaise =
    typeof t.expectedDepositPaise === 'number'
      ? t.expectedDepositPaise
      : typeof t.securityDepositPaise === 'number'
        ? t.securityDepositPaise
        : typeof t.depositPaise === 'number'
          ? t.depositPaise
          : 0;
  if (expPaise > 0 && typeof t.depositPaidPaise === 'number') {
    return Math.max(0, Math.round((expPaise - t.depositPaidPaise) / 100));
  }
  return 0;
};

/**
 * Compute rent collection metrics for Dashboard & Tenant Management.
 * - Expected Rent = sum of monthly rent for all active tenants
 * - Collected Rent = sum of verified payments / paid rent for that month
 * - Pending Due = Unpaid Rent + Unpaid Electricity + Unpaid Deposit/Advance (excluded from Collection)
 * - Collection Rate = Expected Rent === 0 ? 0 : Math.round((Collected / Expected) * 100)
 * - Rent Due Count = exact count of active tenants where Due Pending > 0
 */
export const computeCollectionMetrics = (
  tenants: Tenant[],
  selectedMonth?: string,
  invoices?: RentInvoice[],
  monthlyBills?: MonthlyBillRecord[]
): CollectionMetrics => {
  const currentMonthKey = new Date().toISOString().slice(0, 7);
  const activeTenants = tenants.filter(
    (t) => t.active !== false && t.stayStatus !== 'TERMINATED'
  );

  const monthInvoices =
    selectedMonth && Array.isArray(invoices)
      ? invoices.filter(
          (i) =>
            i.billingMonth === selectedMonth ||
            (i.dueDate && i.dueDate.startsWith(selectedMonth)) ||
            (i.createdAt && i.createdAt.startsWith(selectedMonth))
        )
      : Array.isArray(invoices)
        ? invoices
        : [];

  const isFutureMonth = Boolean(selectedMonth && selectedMonth > currentMonthKey);
  const isPastMonth = Boolean(selectedMonth && selectedMonth < currentMonthKey);

  // For past months: strictly use that month's bills/invoices or tenants who checked in that month
  if (isPastMonth && selectedMonth) {
    const monthBills = Array.isArray(monthlyBills)
      ? monthlyBills.filter((b) => b.billingMonth === selectedMonth)
      : [];
    if (monthBills.length > 0) {
      const expectedRent = monthBills.reduce((sum, b) => sum + (b.totalPayable || b.baseRent || 0), 0);
      const collectedRent = monthBills.reduce((sum, b) => sum + (b.paidAmount || 0), 0);
      const pendingDue = Math.max(0, expectedRent - collectedRent);
      const collectionRate =
        expectedRent === 0 ? 0 : Math.min(100, Math.max(0, Math.round((collectedRent / expectedRent) * 100)));
      const rentDueCount = monthBills.filter((b) => (b.totalPayable || 0) > (b.paidAmount || 0)).length;
      return {
        expectedRent,
        collectedRent,
        pendingDue,
        collectionRate,
        rentDueCount,
        activeTenantsCount: activeTenants.length,
      };
    }

    if (monthInvoices.length > 0) {
      const expectedRent = Math.round(
        monthInvoices.reduce((sum, i) => sum + (i.totalAmountPaise || 0), 0) / 100
      );
      const collectedRent = Math.round(
        monthInvoices.reduce((sum, i) => sum + (i.paidAmountPaise || 0), 0) / 100
      );
      const pendingDue = Math.max(0, expectedRent - collectedRent);
      const collectionRate =
        expectedRent === 0
          ? 0
          : Math.min(100, Math.max(0, Math.round((collectedRent / expectedRent) * 100)));
      const rentDueCount = monthInvoices.filter(
        (i) => (i.totalAmountPaise || 0) > (i.paidAmountPaise || 0)
      ).length;

      return {
        expectedRent,
        collectedRent,
        pendingDue,
        collectionRate,
        rentDueCount,
        activeTenantsCount: activeTenants.length,
      };
    }

    const checkedInThatMonth = activeTenants.filter(
      (t) => (t.checkIn || t.createdAt || '').slice(0, 7) === selectedMonth
    );
    if (checkedInThatMonth.length === 0) {
      return {
        expectedRent: 0,
        collectedRent: 0,
        pendingDue: 0,
        collectionRate: 0,
        rentDueCount: 0,
        activeTenantsCount: 0,
      };
    }
  }

  // If invoices exist for the selected month and no active tenants loaded, derive from invoices
  if (activeTenants.length === 0 && monthInvoices.length > 0) {
    const expectedRent = Math.round(
      monthInvoices.reduce((sum, i) => sum + (i.totalAmountPaise || 0), 0) / 100
    );
    const collectedRent = Math.round(
      monthInvoices.reduce((sum, i) => sum + (i.paidAmountPaise || 0), 0) / 100
    );
    const pendingDue = Math.max(0, expectedRent - collectedRent);
    const collectionRate =
      expectedRent === 0 ? 0 : Math.min(100, Math.max(0, Math.round((collectedRent / expectedRent) * 100)));
    const rentDueCount = monthInvoices.filter(
      (i) => (i.totalAmountPaise || 0) > (i.paidAmountPaise || 0)
    ).length;

    return {
      expectedRent,
      collectedRent,
      pendingDue,
      collectionRate,
      rentDueCount,
      activeTenantsCount: 0,
    };
  }

  const scopedTenants = selectedMonth
    ? activeTenants.filter((t) => {
        const startMonth = (t.checkIn || t.createdAt || '').slice(0, 7);
        return !startMonth || startMonth <= selectedMonth;
      })
    : activeTenants;

  let expectedRent = 0;
  let collectedRent = 0;
  let pendingDue = 0;
  let rentDueCount = 0;

  scopedTenants.forEach((t) => {
    const billForMonth =
      selectedMonth && Array.isArray(monthlyBills)
        ? monthlyBills.find((b) => b.tenancyId === t.id && b.billingMonth === selectedMonth)
        : undefined;

    if (billForMonth) {
      const total = billForMonth.totalPayable || billForMonth.baseRent || 0;
      const paid = Math.max(0, billForMonth.paidAmount || 0);
      const due = Math.max(0, total - paid);
      const depositDue = getTenantDepositDueRupees(t);
      expectedRent += total;
      collectedRent += paid;
      pendingDue += due + depositDue;
      if (due + depositDue > 0) rentDueCount += 1;
      return;
    }

    const baseRent = t.monthlyRentPaise ? Math.round(t.monthlyRentPaise / 100) : 0;

    // For future months without a recorded bill/invoice yet, tenant starts unpaid (0 paid, full rent due)
    if (isFutureMonth && selectedMonth) {
      const invForTenant = monthInvoices.find((i) => (i as any).tenantId === t.id);
      if (invForTenant) {
        const total = Math.round((invForTenant.totalAmountPaise || 0) / 100) || baseRent;
        const paid = Math.round((invForTenant.paidAmountPaise || 0) / 100);
        const due = Math.max(0, total - paid);
        expectedRent += total;
        collectedRent += paid;
        pendingDue += due;
        if (due > 0) rentDueCount += 1;
      } else {
        expectedRent += baseRent;
        pendingDue += baseRent;
        if (baseRent > 0) rentDueCount += 1;
      }
      return;
    }

    const elecBill = typeof t.electricityBillPaise === 'number' ? Math.max(0, Math.round(t.electricityBillPaise / 100)) : 0;
    const elecPaid = typeof t.electricityPaidPaise === 'number' ? Math.max(0, Math.round(t.electricityPaidPaise / 100)) : 0;
    const elecDue = typeof t.electricityDuePaise === 'number' ? Math.max(0, Math.round(t.electricityDuePaise / 100)) : Math.max(0, elecBill - elecPaid);

    const rentDue =
      typeof t.outstandingPaise === 'number'
        ? Math.max(0, Math.round(t.outstandingPaise / 100))
        : t.rentStatus === 'PAID'
          ? 0
          : baseRent;
    const rentPaid = Math.max(0, baseRent - rentDue);

    const depositDue = getTenantDepositDueRupees(t);
    const totalExpected = baseRent + elecBill;
    const totalPaid = rentPaid + elecPaid;
    const totalDue = rentDue + elecDue + depositDue;

    expectedRent += totalExpected;
    collectedRent += totalPaid;
    pendingDue += totalDue;
    if (totalDue > 0) {
      rentDueCount += 1;
    }
  });

  const collectionRate =
    expectedRent === 0
      ? 0
      : Math.min(100, Math.max(0, Math.round((collectedRent / expectedRent) * 100)));

  return {
    expectedRent,
    collectedRent,
    pendingDue,
    collectionRate,
    rentDueCount,
    activeTenantsCount: activeTenants.length,
  };
};

/**
 * Filter expenses by YYYY-MM month string safely.
 */
export const filterExpensesByMonth = (expenses: Expense[], monthKey?: string): Expense[] => {
  if (!monthKey) return expenses;
  return expenses.filter((e) => {
    const dateStr = e.transactionDate || e.expenseDate || e.date || e.createdAt || '';
    return dateStr.startsWith(monthKey);
  });
};

/**
 * Compute expense & profit/loss metrics from real bills + logged variable expenses.
 * - Total Mandatory Cost = sum of all recurring monthly operating bills (Paid + Pending)
 * - Total Expenses = Paid Mandatory Bills + Logged Variable Expenses for that month
 * - Net Profit = Collected Rent (Inflow) - Total Expenses (Outflow)
 */
export const computeExpenseAndProfitMetrics = ({
  collectedRent,
  fixedBills,
  loggedExpenses,
  selectedMonth,
}: {
  collectedRent: number;
  fixedBills: FixedMonthlyBill[];
  loggedExpenses: Expense[];
  selectedMonth?: string;
}): ExpenseAndProfitMetrics => {
  const currentMonthKey = new Date().toISOString().slice(0, 7);
  const applyMandatory = !selectedMonth || selectedMonth === currentMonthKey;
  const totalMandatoryCost = applyMandatory ? fixedBills.reduce((sum, b) => sum + (b.monthlyAmount || 0), 0) : 0;
  const paidMandatoryBills = applyMandatory
    ? fixedBills.filter((b) => b.isPaidThisMonth).reduce((sum, b) => sum + (b.monthlyAmount || 0), 0)
    : 0;
  const pendingMandatoryBills = Math.max(0, totalMandatoryCost - paidMandatoryBills);

  const monthExpenses = selectedMonth
    ? filterExpensesByMonth(loggedExpenses, selectedMonth)
    : loggedExpenses;

  const loggedVariableExpenses = Math.round(
    monthExpenses.reduce((sum, e) => sum + (e.amountPaise || 0), 0) / 100
  );

  const totalExpenses = paidMandatoryBills + loggedVariableExpenses;
  const netProfit = collectedRent - totalExpenses;

  return {
    totalMandatoryCost,
    paidMandatoryBills,
    pendingMandatoryBills,
    loggedVariableExpenses,
    totalExpenses,
    netProfit,
  };
};

/**
 * Compute aggregate period surplus and average monthly profit across a P&L array.
 * Safe against empty arrays (returns 0 instead of NaN).
 */
export const computePeriodPnlMetrics = (records: MonthlyPnlRecord[]): PeriodPnlMetrics => {
  if (!records || records.length === 0) {
    return { netPeriodSurplus: 0, avgMonthlyProfit: 0 };
  }
  const netPeriodSurplus = records.reduce((sum, r) => sum + (r.profit || 0), 0);
  const avgMonthlyProfit = Math.round(netPeriodSurplus / records.length);
  return {
    netPeriodSurplus,
    avgMonthlyProfit,
  };
};

export const DEFAULT_PORTFOLIO_TENANTS: Tenant[] = [];

export interface MonthlyInvoiceBreakdown {
  baseRent: number;
  electricityCharge: number;
  maintenanceCharge: number;
  discount: number;
  totalInvoice: number;
}

/**
 * Single Source of Truth monthly invoice calculator:
 * Total = Base Rent (Bed or Room) + Electricity Bill + Maintenance Fee - Discounts
 */
export const computeMonthlyInvoiceTotal = ({
  baseRent,
  electricityMode = 'INCLUDED',
  electricityFixed = 0,
  prevReading = 0,
  currReading = 0,
  ratePerUnit = 0,
  maintenanceMode = 'INCLUDED',
  maintenanceFee = 0,
  discount = 0,
}: {
  baseRent: number;
  electricityMode?: 'METERED' | 'FIXED' | 'INCLUDED';
  electricityFixed?: number;
  prevReading?: number;
  currReading?: number;
  ratePerUnit?: number;
  maintenanceMode?: 'INCLUDED' | 'EXTRA';
  maintenanceFee?: number;
  discount?: number;
}): MonthlyInvoiceBreakdown => {
  const safeBase = Math.max(0, Math.round(baseRent || 0));
  let electricityCharge = 0;
  if (electricityMode === 'METERED') {
    const units = Math.max(0, (currReading || 0) - (prevReading || 0));
    electricityCharge = Math.round(units * Math.max(0, ratePerUnit || 0));
  } else if (electricityMode === 'FIXED') {
    electricityCharge = Math.max(0, Math.round(electricityFixed || 0));
  }

  const maintenanceCharge =
    maintenanceMode === 'EXTRA' ? Math.max(0, Math.round(maintenanceFee || 0)) : 0;

  const safeDiscount = Math.max(0, Math.round(discount || 0));
  const totalInvoice = Math.max(0, safeBase + electricityCharge + maintenanceCharge - safeDiscount);

  return {
    baseRent: safeBase,
    electricityCharge,
    maintenanceCharge,
    discount: safeDiscount,
    totalInvoice,
  };
};

/**
 * Merges API tenants, default portfolio tenants, locally onboarded custom tenants,
 * and cached payment/deposit overrides into one consistent tenant list across Home, Tenants, and Finance.
 */
export const mergePortfolioTenants = (
  apiTenants: Tenant[],
  customTenants: Tenant[] = [],
  paidOverrides?: Record<string, boolean>,
  cachedTenants: Tenant[] = []
): Tenant[] => {
  const customById = new Map<string, any>(customTenants.map((c) => [c.id, c]));
  const cachedById = new Map<string, any>(cachedTenants.map((c) => [c.id, c]));
  const existingPhones = new Set(apiTenants.map((t) => t.phone));
  const existingIds = new Set(apiTenants.map((t) => t.id));

  const enrichedApi: Tenant[] = apiTenants.map((t: any) => {
    const customMatch = customById.get(t.id);
    const cachedMatch = cachedById.get(t.id);
    const localMeta = customMatch || cachedMatch;
    if (!localMeta) {
      if (paidOverrides && paidOverrides[t.id] === true) {
        return { ...t, rentStatus: 'PAID', outstandingPaise: 0 };
      }
      return t;
    }
    const merged: any = {
      ...t,
      depositDuePaise:
        typeof localMeta.depositDuePaise === 'number' ? localMeta.depositDuePaise : t.depositDuePaise,
      expectedDepositPaise:
        typeof localMeta.expectedDepositPaise === 'number'
          ? localMeta.expectedDepositPaise
          : t.expectedDepositPaise,
      depositPaidPaise:
        typeof localMeta.depositPaidPaise === 'number'
          ? localMeta.depositPaidPaise
          : t.depositPaidPaise,
      electricityBillPaise:
        typeof localMeta.electricityBillPaise === 'number'
          ? localMeta.electricityBillPaise
          : t.electricityBillPaise,
      electricityPaidPaise:
        typeof localMeta.electricityPaidPaise === 'number'
          ? localMeta.electricityPaidPaise
          : t.electricityPaidPaise,
      electricityDuePaise:
        typeof localMeta.electricityDuePaise === 'number'
          ? localMeta.electricityDuePaise
          : t.electricityDuePaise,
      stayStatus: localMeta.stayStatus === 'TERMINATED' ? 'TERMINATED' : t.stayStatus,
      idProofType: t.idProofType || localMeta.idProofType,
      idProofNumber: t.idProofNumber || localMeta.idProofNumber || localMeta.idProof,
      idProof: t.idProof || t.idProofNumber || localMeta.idProof || localMeta.idProofNumber,
      fatherName: t.fatherName || localMeta.fatherName,
      alternatePhone: t.alternatePhone || localMeta.alternatePhone,
      emergencyContact: t.emergencyContact || localMeta.emergencyContact,
      aadhaarNumber: t.aadhaarNumber || localMeta.aadhaarNumber,
      aadhaarFrontPhoto: t.aadhaarFrontPhoto || t.aadhaarFrontUrl || localMeta.aadhaarFrontPhoto || localMeta.aadhaarFrontUrl,
      aadhaarBackPhoto: t.aadhaarBackPhoto || t.aadhaarBackUrl || localMeta.aadhaarBackPhoto || localMeta.aadhaarBackUrl,
      aadhaarFrontUrl: t.aadhaarFrontPhoto || t.aadhaarFrontUrl || localMeta.aadhaarFrontPhoto || localMeta.aadhaarFrontUrl,
      aadhaarBackUrl: t.aadhaarBackPhoto || t.aadhaarBackUrl || localMeta.aadhaarBackPhoto || localMeta.aadhaarBackUrl,
      aadhaarVerified: Boolean(t.aadhaarVerified || localMeta.aadhaarVerified),
      kycStatus: (t.aadhaarVerified || t.kycStatus === 'VERIFIED' || localMeta.aadhaarVerified || localMeta.kycStatus === 'VERIFIED')
        ? 'VERIFIED'
        : (t.kycStatus || localMeta.kycStatus),
    };
    if (customMatch && typeof customMatch._localPaymentUpdatedAt === 'number') {
      merged.outstandingPaise = customMatch.outstandingPaise;
      merged.rentStatus = customMatch.rentStatus;
    } else if (paidOverrides && paidOverrides[t.id] === true) {
      merged.rentStatus = 'PAID';
      merged.outstandingPaise = 0;
    }
    return merged;
  });

  let merged: Tenant[] = [
    ...enrichedApi,
    ...DEFAULT_PORTFOLIO_TENANTS.filter((mt) => !existingPhones.has(mt.phone) && !existingIds.has(mt.id)),
  ];

  if (customTenants.length > 0) {
    const mergedIds = new Set(merged.map((m) => m.id));
    const offlineOnlyCustom = customTenants.filter((c) => !mergedIds.has(c.id));
    merged = [...offlineOnlyCustom, ...merged];
  }

  return merged.map((t) => ({
    ...t,
    active: t.stayStatus === 'TERMINATED' ? false : t.active !== false,
    stayStatus: t.stayStatus === 'TERMINATED' ? 'TERMINATED' : 'ACTIVE',
  }));
};
