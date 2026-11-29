import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from 'react-native';
import {
  UserPlusIcon,
  IndianRupeeIcon,
  TrendingDownIcon,
  BarChart3Icon,
  UtensilsIcon,
  WrenchIcon,
  IdCardIcon,
  ZapIcon,
  FileSignatureIcon,
  BedDoubleIcon,
  QrCodeIcon,
  ScrollTextIcon,
} from '../icons/LucideIcons';

export interface QuickActionsGridProps {
  onAddTenant: () => void;
  onRecordRent: () => void;
  onAddExpense: () => void;
  onViewReports: () => void;
  onFoodMenu: () => void;
  onLogIssue: () => void;
  onGatePass: () => void;
  onPowerBill: () => void;
  onAgreement: () => void;
  onRoomsBeds: () => void;
  onQrStandee: () => void;
  onReceipts: () => void;
}

interface ActionItem {
  id: string;
  label: string;
  accent: string;
  bgTint: string;
  icon: (color: string) => React.ReactNode;
  onPress: () => void;
}

export const QuickActionsGrid: React.FC<QuickActionsGridProps> = ({
  onAddTenant,
  onRecordRent,
  onAddExpense,
  onViewReports,
  onFoodMenu,
  onLogIssue,
  onGatePass,
  onPowerBill,
  onAgreement,
  onRoomsBeds,
  onQrStandee,
  onReceipts,
}) => {
  const row1: ActionItem[] = [
    {
      id: 'add-tenant',
      label: 'Add Tenant',
      accent: '#10B981',
      bgTint: 'rgba(16, 185, 129, 0.10)',
      icon: (c) => <UserPlusIcon color={c} size={20} strokeWidth={1.75} />,
      onPress: onAddTenant,
    },
    {
      id: 'record-rent',
      label: 'Record Rent',
      accent: '#2563EB',
      bgTint: 'rgba(37, 99, 235, 0.10)',
      icon: (c) => <IndianRupeeIcon color={c} size={20} strokeWidth={1.75} />,
      onPress: onRecordRent,
    },
    {
      id: 'add-expense',
      label: 'Add Expense',
      accent: '#F43F5E',
      bgTint: 'rgba(244, 63, 94, 0.10)',
      icon: (c) => <TrendingDownIcon color={c} size={20} strokeWidth={1.75} />,
      onPress: onAddExpense,
    },
    {
      id: 'view-reports',
      label: 'View Reports',
      accent: '#6366F1',
      bgTint: 'rgba(99, 102, 241, 0.10)',
      icon: (c) => <BarChart3Icon color={c} size={20} strokeWidth={1.75} />,
      onPress: onViewReports,
    },
  ];

  const row2: ActionItem[] = [
    {
      id: 'food-menu',
      label: 'Food Menu',
      accent: '#F59E0B',
      bgTint: 'rgba(245, 158, 11, 0.10)',
      icon: (c) => <UtensilsIcon color={c} size={20} strokeWidth={1.75} />,
      onPress: onFoodMenu,
    },
    {
      id: 'log-issue',
      label: 'Log Issue',
      accent: '#475569',
      bgTint: 'rgba(71, 85, 105, 0.10)',
      icon: (c) => <WrenchIcon color={c} size={20} strokeWidth={1.75} />,
      onPress: onLogIssue,
    },
    {
      id: 'gate-pass',
      label: 'Gate Pass',
      accent: '#14B8A6',
      bgTint: 'rgba(20, 184, 166, 0.10)',
      icon: (c) => <IdCardIcon color={c} size={20} strokeWidth={1.75} />,
      onPress: onGatePass,
    },
    {
      id: 'power-bill',
      label: 'Power Bill',
      accent: '#EAB308',
      bgTint: 'rgba(234, 179, 8, 0.10)',
      icon: (c) => <ZapIcon color={c} size={20} strokeWidth={1.75} />,
      onPress: onPowerBill,
    },
  ];

  const row3: ActionItem[] = [
    {
      id: 'agreement',
      label: 'Agreement',
      accent: '#8B5CF6',
      bgTint: 'rgba(139, 92, 246, 0.10)',
      icon: (c) => <FileSignatureIcon color={c} size={20} strokeWidth={1.75} />,
      onPress: onAgreement,
    },
    {
      id: 'rooms-beds',
      label: 'Rooms/Beds',
      accent: '#0EA5E9',
      bgTint: 'rgba(14, 165, 233, 0.10)',
      icon: (c) => <BedDoubleIcon color={c} size={20} strokeWidth={1.75} />,
      onPress: onRoomsBeds,
    },
    {
      id: 'qr-standee',
      label: 'QR Standee',
      accent: '#1E293B',
      bgTint: 'rgba(30, 41, 59, 0.10)',
      icon: (c) => <QrCodeIcon color={c} size={20} strokeWidth={1.75} />,
      onPress: onQrStandee,
    },
    {
      id: 'receipts',
      label: 'Receipts',
      accent: '#059669',
      bgTint: 'rgba(5, 150, 105, 0.10)',
      icon: (c) => <ScrollTextIcon color={c} size={20} strokeWidth={1.75} />,
      onPress: onReceipts,
    },
  ];

  const renderSection = (title: string, items: ActionItem[]) => (
    <View style={styles.sectionWrap}>
      <Text style={styles.sectionHeader}>{title}</Text>
      <View style={styles.rowGrid}>
        {items.map((item) => (
          <TouchableOpacity
            key={item.id}
            style={styles.actionCol}
            onPress={item.onPress}
            activeOpacity={0.7}
          >
            <View
              style={[
                styles.squircleIcon,
                { backgroundColor: item.bgTint },
              ]}
            >
              {item.icon(item.accent)}
            </View>
            <Text style={styles.actionLabel} numberOfLines={1}>
              {item.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  return (
    <View style={styles.cardContainer}>
      {renderSection('OPERATIONS', row1)}
      <View style={styles.sectionDivider} />
      {renderSection('PG SERVICES', row2)}
      <View style={styles.sectionDivider} />
      {renderSection('FACILITY & LEGAL', row3)}
    </View>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 16,
    paddingVertical: 16,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
  },
  sectionWrap: {
    paddingHorizontal: 4,
  },
  sectionHeader: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 10,
    paddingHorizontal: 8,
  },
  rowGrid: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  actionCol: {
    width: '25%',
    alignItems: 'center',
    paddingVertical: 2,
  },
  squircleIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  actionLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1E293B',
    textAlign: 'center',
    lineHeight: 15,
  },
  sectionDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 12,
    marginHorizontal: 8,
  },
});
