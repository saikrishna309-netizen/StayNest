import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';

const FULL_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const AVAILABLE_YEARS = ['2024', '2025', '2026', '2027', '2028', '2029', '2030'];

export function formatMonthLabel(monthKey: string): { label: string; shortLabel: string; value: string } {
  const [yr, mStr] = (monthKey || '2026-11').split('-');
  const mIdx = Math.max(0, Math.min(11, (parseInt(mStr, 10) || 11) - 1));
  return {
    value: monthKey,
    label: `${FULL_MONTHS[mIdx]} ${yr}`,
    shortLabel: `${SHORT_MONTHS[mIdx]} ${yr}`,
  };
}

interface MonthYearPickerModalProps {
  visible: boolean;
  selectedMonth: string; // YYYY-MM
  onSelect: (monthKey: string) => void;
  onClose: () => void;
}

export const MonthYearPickerModal: React.FC<MonthYearPickerModalProps> = ({
  visible,
  selectedMonth,
  onSelect,
  onClose,
}) => {
  const [pickerYear, setPickerYear] = useState('2026');

  useEffect(() => {
    if (visible && selectedMonth) {
      const yr = selectedMonth.split('-')[0];
      if (yr && AVAILABLE_YEARS.includes(yr)) {
        setPickerYear(yr);
      }
    }
  }, [visible, selectedMonth]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.title}>Select Month & Year</Text>
              <Text style={styles.subtitle}>View past, current, or future months</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TouchableOpacity
                onPress={() => {
                  const nowKey = new Date().toISOString().slice(0, 7);
                  onSelect(nowKey);
                  onClose();
                }}
                style={styles.todayPill}
              >
                <Text style={styles.todayPillText}>Today</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Year Selector */}
          <Text style={styles.sectionLabel}>YEAR</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.yearsRow}
            style={{ marginBottom: 16 }}
          >
            {AVAILABLE_YEARS.map((yr) => {
              const active = pickerYear === yr;
              return (
                <TouchableOpacity
                  key={yr}
                  style={[styles.yearPill, active && styles.yearPillActive]}
                  onPress={() => setPickerYear(yr)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.yearText, active && styles.yearTextActive]}>{yr}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Month Grid (3x4) */}
          <Text style={styles.sectionLabel}>MONTH</Text>
          <View style={styles.monthGrid}>
            {SHORT_MONTHS.map((mName, idx) => {
              const key = `${pickerYear}-${String(idx + 1).padStart(2, '0')}`;
              const isSelected = selectedMonth === key;
              return (
                <TouchableOpacity
                  key={key}
                  style={[styles.monthCell, isSelected && styles.monthCellActive]}
                  onPress={() => {
                    onSelect(key);
                    onClose();
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.monthCellText, isSelected && styles.monthCellTextActive]}>
                    {mName}
                  </Text>
                  <Text style={[styles.monthCellYear, isSelected && { color: '#ffedd5' }]}>
                    {pickerYear}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#ffffff',
    borderRadius: 22,
    padding: 20,
    borderWidth: 1.5,
    borderColor: '#fed7aa',
    shadowColor: '#0f172a',
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 6,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1e293b',
  },
  subtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
  },
  todayPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#ea580c',
  },
  closeText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#475569',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.7,
    marginBottom: 8,
  },
  yearsRow: {
    gap: 8,
  },
  yearPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  yearPillActive: {
    backgroundColor: '#0f172a',
    borderColor: '#0f172a',
  },
  yearText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  yearTextActive: {
    color: '#ffffff',
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  monthCell: {
    width: '31%',
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
  },
  monthCellActive: {
    backgroundColor: '#ea580c',
    borderColor: '#ea580c',
  },
  monthCellText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0f172a',
  },
  monthCellTextActive: {
    color: '#ffffff',
  },
  monthCellYear: {
    fontSize: 10.5,
    color: '#64748b',
    marginTop: 1,
  },
});
