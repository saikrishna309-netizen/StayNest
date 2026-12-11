import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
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
  const [showAll, setShowAll] = useState(false);

  const row1: ActionItem[] = [
    {
      id: 'record-rent',
      label: 'Record Rent',
      accent: '#16A34A',
      bgTint: '#DCFCE7',
      icon: (c) => <IndianRupeeIcon color={c} size={20} strokeWidth={2} />,
      onPress: onRecordRent,
    },
    {
      id: 'add-tenant',
      label: 'Add Tenant',
      accent: '#2563EB',
      bgTint: '#DBEAFE',
      icon: (c) => <UserPlusIcon color={c} size={20} strokeWidth={2} />,
      onPress: onAddTenant,
    },
    {
      id: 'view-reports',
      label: 'View Reports',
      accent: '#0284C7',
      bgTint: '#E0F2FE',
      icon: (c) => <BarChart3Icon color={c} size={20} strokeWidth={2} />,
      onPress: onViewReports,
    },
    {
      id: 'add-expense',
      label: 'Add Expense',
      accent: '#CA8A04',
      bgTint: '#FEF9C3',
      icon: (c) => <TrendingDownIcon color={c} size={20} strokeWidth={2} />,
      onPress: onAddExpense,
    },
  ];

  const row2: ActionItem[] = [
    {
      id: 'log-issue',
      label: 'Log Issue',
      accent: '#EA580C',
      bgTint: '#FFEDD5',
      icon: (c) => <WrenchIcon color={c} size={20} strokeWidth={2} />,
      onPress: onLogIssue,
    },
    {
      id: 'gate-pass',
      label: 'Gate Pass',
      accent: '#7C3AED',
      bgTint: '#F3E8FF',
      icon: (c) => <IdCardIcon color={c} size={20} strokeWidth={2} />,
      onPress: onGatePass,
    },
    {
      id: 'food-menu',
      label: 'Food Menu',
      accent: '#0D9488',
      bgTint: '#CCFBF1',
      icon: (c) => <UtensilsIcon color={c} size={20} strokeWidth={2} />,
      onPress: onFoodMenu,
    },
    {
      id: 'power-bill',
      label: 'Power Bill',
      accent: '#16A34A',
      bgTint: '#DCFCE7',
      icon: (c) => <ZapIcon color={c} size={20} strokeWidth={2} />,
      onPress: onPowerBill,
    },
  ];

  const row3: ActionItem[] = [
    {
      id: 'agreement',
      label: 'Agreement',
      accent: '#EA580C',
      bgTint: '#FFEDD5',
      icon: (c) => <FileSignatureIcon color={c} size={20} strokeWidth={2} />,
      onPress: onAgreement,
    },
    {
      id: 'rooms-beds',
      label: 'Properties',
      accent: '#2563EB',
      bgTint: '#DBEAFE',
      icon: (c) => <BedDoubleIcon color={c} size={20} strokeWidth={2} />,
      onPress: onRoomsBeds,
    },
    {
      id: 'qr-standee',
      label: 'QR Standee',
      accent: '#1E293B',
      bgTint: '#F1F5F9',
      icon: (c) => <QrCodeIcon color={c} size={20} strokeWidth={2} />,
      onPress: onQrStandee,
    },
    {
      id: 'receipts',
      label: 'Receipts',
      accent: '#059669',
      bgTint: '#D1FAE5',
      icon: (c) => <ScrollTextIcon color={c} size={20} strokeWidth={2} />,
      onPress: onReceipts,
    },
  ];

  const renderRow = (items: ActionItem[]) => (
    <View style={styles.rowGrid}>
      {items.map((item) => (
        <TouchableOpacity
          key={item.id}
          style={styles.actionTileCard}
          onPress={item.onPress}
          activeOpacity={0.78}
        >
          <View style={[styles.squircleIcon, { backgroundColor: item.bgTint }]}>
            {item.icon(item.accent)}
          </View>
          <Text style={styles.actionLabel} numberOfLines={2}>
            {item.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  return (
    <View style={styles.wrapper}>
      <View style={styles.topHeaderRow}>
        <Text style={styles.topHeaderTitle}>Quick actions</Text>
        <TouchableOpacity onPress={() => setShowAll((p) => !p)} activeOpacity={0.75}>
          <Text style={styles.seeAllText}>{showAll ? 'Show less ▴' : 'See all ›'}</Text>
        </TouchableOpacity>
      </View>

      <View style={{ gap: 10 }}>
        {renderRow(row1)}
        {renderRow(row2)}
        {showAll && renderRow(row3)}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 16,
  },
  topHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  topHeaderTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#1e293b',
    letterSpacing: -0.2,
  },
  seeAllText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#EA580C',
  },
  rowGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  actionTileCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    minHeight: 92,
  },
  squircleIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  actionLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#111827',
    textAlign: 'center',
    lineHeight: 15,
  },
});
