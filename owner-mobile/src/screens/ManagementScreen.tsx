import React from 'react';
import { View, StyleSheet } from 'react-native';
import { FinanceScreen } from './FinanceScreen';
import { Property } from '../types';

interface ManagementScreenProps {
  onBackToDashboard?: () => void;
  selectedPropertyId?: string | null;
  selectedMonth?: string;
  onMonthChange?: (month: string) => void;
  onActivePropertyChange?: (property: Property) => void;
}

export const ManagementScreen: React.FC<ManagementScreenProps> = ({
  onBackToDashboard,
  selectedPropertyId,
  selectedMonth,
  onMonthChange,
  onActivePropertyChange,
}) => {
  return (
    <View style={styles.container}>
      {/* Dedicated Finance, Expenses & Rent Ledger Screen */}
      <FinanceScreen
        onBack={onBackToDashboard || (() => {})}
        selectedPropertyId={selectedPropertyId}
        selectedMonth={selectedMonth}
        onMonthChange={onMonthChange}
        onActivePropertyChange={onActivePropertyChange}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});
