import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Alert,
  Platform,
  SafeAreaView,
  StatusBar,
  Linking,
} from 'react-native';
import Svg, { Path, Circle } from 'react-native-svg';
import { Property, DailyFoodMenu } from '../../types';

const Ionicons: React.FC<{ name: string; size?: number; color?: string }> = ({
  name,
  size = 16,
  color = '#ea580c',
}) => {
  const pathMap: Record<string, string> = {
    'chevron-back': 'M15 18l-6-6 6-6',
    'chevron-up': 'M18 15l-6-6-6 6',
    'chevron-down': 'M6 9l6 6 6-6',
    'close-outline': 'M18 6L6 18M6 6l12 12',
    'create-outline': 'M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7M18.5 2.5a2.12 2.12 0 013 3L12 15l-4 1 1-4 9.5-9.5z',
    'business-outline': 'M3 21h18M5 21V7l8-4v18M19 21V11l-6-4M9 9v.01M9 12v.01M9 15v.01',
    'checkmark-circle': 'M22 11.08V12a10 10 0 11-5.93-9.14M22 4L12 14.01l-3-3',
    'restaurant-outline': 'M3 2v7c0 1.1.9 2 2 2h4a2 2 0 002-2V2M7 2v20M21 15V2v0a5 5 0 00-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7',
    'sunny-outline': 'M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41',
    'cafe-outline': 'M17 8h1a4 4 0 110 8h-1M3 8h14v9a4 4 0 01-4 4H7a4 4 0 01-4-4Z',
    'moon-outline': 'M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z',
  };
  const d = pathMap[name] || 'M12 2v20M2 12h20';
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {name === 'sunny-outline' && <Circle cx="12" cy="12" r="4" stroke={color} strokeWidth="2" />}
      <Path d={d} stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
};
import { safeStorage } from '../../utils/safeStorage';

interface FoodMenuModalProps {
  visible: boolean;
  onClose: () => void;
  properties: Property[];
  initialPropertyId?: string;
}

type DayOfWeek = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';

const DAYS_OF_WEEK: DayOfWeek[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

const DEFAULT_WEEKLY_MENU: Record<DayOfWeek, DailyFoodMenu> = {
  Monday: {
    breakfast: 'Idli, Medu Vada, Coconut Chutney, Hot Sambar & Filter Coffee',
    lunch: 'Steamed Rice, Dal Tadka, Aloo Gobi Masala, Curd, Roasted Papad & Pickle',
    snacks: 'Crispy Onion Pakoda & Masala Chai',
    dinner: 'Soft Phulkas / Rotis, Paneer Butter Masala, Jeera Rice, Rasam & Gulab Jamun',
  },
  Tuesday: {
    breakfast: 'Masala Dosa, Tomato Chutney, Sambar & Tea / Coffee',
    lunch: 'Steamed Rice, Tomato Dal, Bhindi Fry, Sambar, Fresh Curd & Appalam',
    snacks: 'Hot Veg Samosa & Ginger Tea',
    dinner: 'Chapati, Mixed Veg Korma, Veg Pulao, Curd & Fresh Cut Fruits',
  },
  Wednesday: {
    breakfast: 'Puri with Potato Masala / Aloo Bhaji, Chutney & Filter Coffee',
    lunch: 'Rice, Andhra Dal, Egg Curry / Paneer Curry, Rasam & Curd',
    snacks: 'Sweet Corn Chaat & Cardamom Tea',
    dinner: 'Phulkas, Chicken Curry (Special) / Malai Kofta, Biryani Rice & Ice Cream',
  },
  Thursday: {
    breakfast: 'Poha with Roasted Peanuts, Sev, Green Chutney & Tea',
    lunch: 'Steamed Rice, Palak Dal, Capsicum Paneer, Tomato Rasam & Curd',
    snacks: 'Mirchi Bajji & Irani Chai',
    dinner: 'Rotis, Dal Makhani, Peas Pulao, Curd & Rice Kheer',
  },
  Friday: {
    breakfast: 'Uttapam / Set Dosa, Coconut & Peanut Chutney, Sambar & Coffee',
    lunch: 'Steamed Rice, Kadi Pakoda, Cabbage Poriyal, Garlic Rasam & Curd',
    snacks: 'Bhel Puri / Sev Puri & Hot Tea',
    dinner: 'Phulkas, Shahi Paneer, Dum Aloo, Fried Rice & Fruit Custard',
  },
  Saturday: {
    breakfast: 'Aloo Paratha with Fresh Curd, Butter & Green Chutney',
    lunch: 'Special Hyderabadi Veg Biryani / Chicken Dum Biryani, Mirchi Ka Salan, Raita',
    snacks: 'Crispy Aloo Bonda & Filter Coffee',
    dinner: 'Chapati, Chana Masala, Jeera Rice, Curd & Semiya Payasam',
  },
  Sunday: {
    breakfast: 'Mysore Bonda / Goli Baje, Allam Chutney & Hot Coffee',
    lunch: 'Sunday Feast: Bagara Rice, Special Chicken Fry / Mushroom Masala, Dalcha & Curd',
    snacks: 'Piping Hot Bun Maska & Irani Chai',
    dinner: 'Light Dinner: Khichdi with Kadhi / Rotis, Aloo Mutter, Curd & Sweet',
  },
};

export const FoodMenuModal: React.FC<FoodMenuModalProps> = ({
  visible,
  onClose,
  properties,
  initialPropertyId,
}) => {
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>(
    initialPropertyId || properties[0]?.id || 'prop-pg-1'
  );
  const [showPropertyDropdown, setShowPropertyDropdown] = useState(false);

  // Day selection
  const dayNames: DayOfWeek[] = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const todayIndex = new Date().getDay();
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>(dayNames[todayIndex]);

  // Menu data & availability flag
  const [hasMenu, setHasMenu] = useState(false);
  const [weeklyMenu, setWeeklyMenu] = useState<Record<DayOfWeek, DailyFoodMenu>>(DEFAULT_WEEKLY_MENU);
  const [isEditing, setIsEditing] = useState(false);
  const [editBreakfast, setEditBreakfast] = useState('');
  const [editLunch, setEditLunch] = useState('');
  const [editSnacks, setEditSnacks] = useState('');
  const [editDinner, setEditDinner] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (initialPropertyId) {
      setSelectedPropertyId(initialPropertyId);
    }
  }, [initialPropertyId]);

  useEffect(() => {
    if (visible) {
      loadMenu();
    }
  }, [visible, selectedPropertyId]);

  useEffect(() => {
    const curr = weeklyMenu[selectedDay] || DEFAULT_WEEKLY_MENU[selectedDay];
    setEditBreakfast(curr.breakfast || '');
    setEditLunch(curr.lunch || '');
    setEditSnacks(curr.snacks || '');
    setEditDinner(curr.dinner || '');
  }, [selectedDay, weeklyMenu]);

  const loadMenu = async () => {
    try {
      const enabledKey = `@staynest_food_menu_enabled_${selectedPropertyId}`;
      const isEnabled = await safeStorage.getItem(enabledKey);
      setHasMenu(isEnabled === 'true');

      const menuKey = `@staynest_food_menu_${selectedPropertyId}`;
      const stored = await safeStorage.getItem(menuKey);
      if (stored) {
        setWeeklyMenu(JSON.parse(stored));
      } else {
        setWeeklyMenu(DEFAULT_WEEKLY_MENU);
      }
    } catch {
      setHasMenu(false);
      setWeeklyMenu(DEFAULT_WEEKLY_MENU);
    }
  };

  const handleSaveDayMenu = async () => {
    setSaving(true);
    try {
      const updated: Record<DayOfWeek, DailyFoodMenu> = {
        ...weeklyMenu,
        [selectedDay]: {
          breakfast: editBreakfast.trim(),
          lunch: editLunch.trim(),
          snacks: editSnacks.trim(),
          dinner: editDinner.trim(),
        },
      };
      setWeeklyMenu(updated);
      setHasMenu(true);

      const menuKey = `@staynest_food_menu_${selectedPropertyId}`;
      await safeStorage.setItem(menuKey, JSON.stringify(updated));

      const enabledKey = `@staynest_food_menu_enabled_${selectedPropertyId}`;
      await safeStorage.setItem(enabledKey, 'true');

      setIsEditing(false);
      const alertMsg = `✓ ${selectedDay}'s food menu published to Restaurant Book!`;
      if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.alert === 'function') {
        window.alert(alertMsg);
      } else {
        Alert.alert('✓ Menu Published', alertMsg);
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Could not save menu');
    } finally {
      setSaving(false);
    }
  };

  const handleAutofillDefault = () => {
    const def = DEFAULT_WEEKLY_MENU[selectedDay];
    setEditBreakfast(def.breakfast);
    setEditLunch(def.lunch);
    setEditSnacks(def.snacks);
    setEditDinner(def.dinner);
  };

  const handleDisableMenu = async () => {
    try {
      const enabledKey = `@staynest_food_menu_enabled_${selectedPropertyId}`;
      await safeStorage.setItem(enabledKey, 'false');
      setHasMenu(false);
      setIsEditing(false);
      const alertMsg = 'Food menu disabled. PG will now show "No menu available".';
      if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.alert === 'function') {
        window.alert(alertMsg);
      } else {
        Alert.alert('Menu Unpublished', alertMsg);
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to disable menu');
    }
  };

  const handleShareMenuWhatsApp = () => {
    try {
      const dayMenu = weeklyMenu[selectedDay] || DEFAULT_WEEKLY_MENU[selectedDay];
      const propName = currentPropObj?.name || 'StayNests PG';
      const text = [
        '━━━━━━━━━━━━━━━━━━━━',
        `🍽️ *${propName.toUpperCase()} - DAILY FOOD MENU*`,
        `📅 *Day: ${selectedDay}*`,
        '━━━━━━━━━━━━━━━━━━━━',
        '🌅 *Morning Breakfast (7:30 AM - 9:30 AM):*',
        `${dayMenu.breakfast || 'Not scheduled'}`,
        '',
        '🍛 *Afternoon Lunch (12:30 PM - 2:30 PM):*',
        `${dayMenu.lunch || 'Not scheduled'}`,
        '',
        '☕ *High Tea & Evening Snacks (5:00 PM - 6:30 PM):*',
        `${dayMenu.snacks || 'Not scheduled'}`,
        '',
        '🌙 *Night Dinner (7:30 PM - 10:00 PM):*',
        `${dayMenu.dinner || 'Not scheduled'}`,
        '━━━━━━━━━━━━━━━━━━━━',
        'Enjoy your meals! ✨ Managed via StayNests',
      ].join('\n');

      const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
      Linking.openURL(waUrl);
    } catch {
      Alert.alert('Error', 'Unable to open WhatsApp.');
    }
  };

  const currentPropObj = properties.find((p) => p.id === selectedPropertyId) || properties[0];
  const activeDayMenu = weeklyMenu[selectedDay] || DEFAULT_WEEKLY_MENU[selectedDay];

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        {/* Header Bar */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.backBtn} activeOpacity={0.7}>
            <Ionicons name="chevron-back" size={20} color="#0f172a" />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle} numberOfLines={1}>Food Menu</Text>
            <Text style={styles.headerSub} numberOfLines={1}>
              {hasMenu ? 'Weekly PG Dining Schedule' : 'No Active Menu'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => setIsEditing(!isEditing)}
            style={[styles.editBtn, isEditing && styles.editBtnCancel]}
            activeOpacity={0.75}
          >
            <Ionicons
              name={isEditing ? 'close-outline' : 'create-outline'}
              size={15}
              color={isEditing ? '#dc2626' : '#ea580c'}
            />
            <Text style={[styles.editBtnText, isEditing && { color: '#dc2626' }]}>
              {isEditing ? 'Cancel' : 'Edit'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Property Selector */}
        <View style={styles.propSelectorWrap}>
          <TouchableOpacity
            style={styles.propSelectorBtn}
            onPress={() => setShowPropertyDropdown(!showPropertyDropdown)}
            activeOpacity={0.8}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
              <View style={styles.propIconBadge}>
                <Ionicons name="business-outline" size={16} color="#ea580c" />
              </View>
              <Text style={styles.propNameText} numberOfLines={1}>
                {currentPropObj?.name || 'StayNests PG'}
              </Text>
            </View>
            <View style={styles.switchPill}>
              <Text style={styles.switchPillText}>Switch</Text>
              <Ionicons
                name={showPropertyDropdown ? 'chevron-up' : 'chevron-down'}
                size={13}
                color="#ea580c"
              />
            </View>
          </TouchableOpacity>

          {showPropertyDropdown && (
            <View style={styles.propDropdownMenu}>
              {properties.map((p) => {
                const isSelected = p.id === selectedPropertyId;
                return (
                  <TouchableOpacity
                    key={p.id}
                    style={[styles.propDropdownItem, isSelected && styles.propDropdownItemActive]}
                    onPress={() => {
                      setSelectedPropertyId(p.id);
                      setShowPropertyDropdown(false);
                    }}
                  >
                    <Ionicons
                      name="business-outline"
                      size={15}
                      color={isSelected ? '#ea580c' : '#64748b'}
                    />
                    <Text
                      style={[
                        styles.propDropdownText,
                        isSelected && { color: '#ea580c', fontWeight: '800' },
                      ]}
                      numberOfLines={1}
                    >
                      {p.name}
                    </Text>
                    {isSelected && <Ionicons name="checkmark-circle" size={16} color="#ea580c" />}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>

        {/* ─── CASE A: NO MENU AVAILABLE (AND NOT IN EDIT MODE) ─── */}
        {!hasMenu && !isEditing ? (
          <View style={styles.noMenuContainer}>
            <View style={styles.menuBookCover}>
              <View style={styles.coverIconCircle}>
                <Ionicons name="restaurant-outline" size={34} color="#ea580c" />
              </View>
              <Text style={styles.coverTitle}>StayNests Dining</Text>
              <Text style={styles.noMenuHeading}>No Menu Available</Text>
              <Text style={styles.noMenuDescription}>
                A daily food schedule has not been published for this PG yet. Add your weekly meals so residents can view Breakfast, Lunch, Snacks, and Dinner timings.
              </Text>

              <TouchableOpacity
                style={styles.setupMenuBtn}
                onPress={() => setIsEditing(true)}
                activeOpacity={0.85}
              >
                <Ionicons name="create-outline" size={17} color="#ffffff" />
                <Text style={styles.setupMenuBtnText}>Set Up & Edit Menu</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          /* ─── CASE B & C: ACTIVE RESTAURANT BOOK OR EDITING MODE ─── */
          <View style={{ flex: 1 }}>
            {/* Silk Ribbon Bookmark Day Selector */}
            <View style={styles.ribbonContainer}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.ribbonScroll}
              >
                {DAYS_OF_WEEK.map((d) => {
                  const isSel = selectedDay === d;
                  const isToday = d === dayNames[todayIndex];
                  return (
                    <TouchableOpacity
                      key={d}
                      style={[
                        styles.ribbonTab,
                        isSel && styles.ribbonTabActive,
                        isToday && !isSel && styles.ribbonTabToday,
                      ]}
                      onPress={() => setSelectedDay(d)}
                      activeOpacity={0.75}
                    >
                      <Text
                        style={[
                          styles.ribbonTabText,
                          isSel && styles.ribbonTabTextActive,
                          isToday && !isSel && { color: '#b45309', fontWeight: '800' },
                        ]}
                      >
                        {d.slice(0, 3)}
                      </Text>
                      {isToday && (
                        <View style={[styles.ribbonDot, isSel && { backgroundColor: '#fef08a' }]} />
                      )}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            {/* Restaurant Book Content Body */}
            <ScrollView style={styles.bookBody} contentContainerStyle={{ paddingBottom: 40 }}>
              <View style={styles.restaurantBookPage}>
                {/* Day Header */}
                <View style={styles.bookPageHeader}>
                  <Text style={styles.bookDayTitle}>{selectedDay}</Text>
                  <View style={styles.todayBadge}>
                    <Text style={styles.bookCuisineSubtitle}>
                      {selectedDay === dayNames[todayIndex]
                        ? 'Serving Today • Homestyle Dining'
                        : 'Homestyle PG Dining Schedule'}
                    </Text>
                  </View>
                </View>

                <View style={styles.bookOrnamentalLine} />

                {/* 1. MORNING BREAKFAST */}
                <View style={styles.courseSection}>
                  <View style={styles.courseHeader}>
                    <View style={styles.courseTitleRow}>
                      <View style={styles.courseIconBadge}>
                        <Ionicons name="sunny-outline" size={16} color="#ea580c" />
                      </View>
                      <Text style={styles.courseTitle}>Morning Breakfast</Text>
                    </View>
                    <View style={styles.courseTimeBadge}>
                      <Text style={styles.courseTimeText}>7:30 AM – 9:30 AM</Text>
                    </View>
                  </View>
                  <View style={styles.dietBadgeRow}>
                    <Text style={styles.dietBadgeGreen}>Pure Veg Homestyle</Text>
                  </View>
                  {isEditing ? (
                    <TextInput
                      style={styles.courseInput}
                      value={editBreakfast}
                      onChangeText={setEditBreakfast}
                      multiline
                      placeholder="e.g. Idli, Medu Vada, Sambar & Filter Coffee"
                    />
                  ) : (
                    <Text style={styles.dishNamesText}>
                      {activeDayMenu.breakfast || 'No dishes scheduled'}
                    </Text>
                  )}
                </View>

                <View style={styles.courseDivider} />

                {/* 2. AFTERNOON LUNCH */}
                <View style={styles.courseSection}>
                  <View style={styles.courseHeader}>
                    <View style={styles.courseTitleRow}>
                      <View style={styles.courseIconBadge}>
                        <Ionicons name="restaurant-outline" size={16} color="#ea580c" />
                      </View>
                      <Text style={styles.courseTitle}>Afternoon Lunch</Text>
                    </View>
                    <View style={styles.courseTimeBadge}>
                      <Text style={styles.courseTimeText}>12:30 PM – 2:30 PM</Text>
                    </View>
                  </View>
                  <View style={styles.dietBadgeRow}>
                    <Text style={styles.dietBadgeGreen}>Traditional Full Thali</Text>
                  </View>
                  {isEditing ? (
                    <TextInput
                      style={styles.courseInput}
                      value={editLunch}
                      onChangeText={setEditLunch}
                      multiline
                      placeholder="e.g. Steamed Rice, Dal Tadka, Paneer Masala, Curd & Papad"
                    />
                  ) : (
                    <Text style={styles.dishNamesText}>
                      {activeDayMenu.lunch || 'No dishes scheduled'}
                    </Text>
                  )}
                </View>

                <View style={styles.courseDivider} />

                {/* 3. HIGH TEA & EVENING SNACKS */}
                <View style={styles.courseSection}>
                  <View style={styles.courseHeader}>
                    <View style={styles.courseTitleRow}>
                      <View style={styles.courseIconBadge}>
                        <Ionicons name="cafe-outline" size={16} color="#ea580c" />
                      </View>
                      <Text style={styles.courseTitle}>High Tea & Snacks</Text>
                    </View>
                    <View style={styles.courseTimeBadge}>
                      <Text style={styles.courseTimeText}>5:00 PM – 6:30 PM</Text>
                    </View>
                  </View>
                  <View style={styles.dietBadgeRow}>
                    <Text style={styles.dietBadgeOrange}>Fresh Brew & Crisps</Text>
                  </View>
                  {isEditing ? (
                    <TextInput
                      style={styles.courseInput}
                      value={editSnacks}
                      onChangeText={setEditSnacks}
                      multiline
                      placeholder="e.g. Crispy Onion Pakoda & Masala Chai"
                    />
                  ) : (
                    <Text style={styles.dishNamesText}>
                      {activeDayMenu.snacks || 'No dishes scheduled'}
                    </Text>
                  )}
                </View>

                <View style={styles.courseDivider} />

                {/* 4. NIGHT DINNER */}
                <View style={styles.courseSection}>
                  <View style={styles.courseHeader}>
                    <View style={styles.courseTitleRow}>
                      <View style={styles.courseIconBadge}>
                        <Ionicons name="moon-outline" size={16} color="#ea580c" />
                      </View>
                      <Text style={styles.courseTitle}>Night Dinner</Text>
                    </View>
                    <View style={styles.courseTimeBadge}>
                      <Text style={styles.courseTimeText}>7:30 PM – 10:00 PM</Text>
                    </View>
                  </View>
                  <View style={styles.dietBadgeRow}>
                    <Text style={styles.dietBadgePurple}>Chef's Warm Dinner</Text>
                  </View>
                  {isEditing ? (
                    <TextInput
                      style={styles.courseInput}
                      value={editDinner}
                      onChangeText={setEditDinner}
                      multiline
                      placeholder="e.g. Soft Phulkas, Paneer Butter Masala, Jeera Rice & Sweet"
                    />
                  ) : (
                    <Text style={styles.dishNamesText}>
                      {activeDayMenu.dinner || 'No dishes scheduled'}
                    </Text>
                  )}
                </View>

                <View style={styles.bookOrnamentalLine} />

                {/* Edit Mode Quick Tools & Actions */}
                {isEditing ? (
                  <View style={styles.editControlsWrap}>
                    <TouchableOpacity
                      style={styles.autofillBtn}
                      onPress={handleAutofillDefault}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.autofillBtnText}>✨ Fill Recommended PG Menu</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.saveMenuBtn}
                      onPress={handleSaveDayMenu}
                      disabled={saving}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.saveMenuBtnText}>
                        {saving ? 'Publishing...' : `✓ Save & Publish ${selectedDay}'s Menu`}
                      </Text>
                    </TouchableOpacity>

                    {hasMenu && (
                      <TouchableOpacity
                        style={styles.disableMenuBtn}
                        onPress={handleDisableMenu}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.disableMenuBtnText}>
                          🗑️ Mark No Menu Available for This PG
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ) : (
                  <View style={styles.viewModeActionRow}>
                    <TouchableOpacity
                      style={styles.shareWhatsAppBtn}
                      onPress={handleShareMenuWhatsApp}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.shareWhatsAppBtnText}>📲 Share Menu on WhatsApp</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.editThisDayBtn}
                      onPress={() => setIsEditing(true)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.editThisDayBtnText}>✏️ Edit {selectedDay}'s Menu</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.unpublishBtn}
                      onPress={handleDisableMenu}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.unpublishBtnText}>🚫 Unpublish (Show No Menu)</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            </ScrollView>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 28) + 10 : 12,
    paddingBottom: 12,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#fed7aa',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#fed7aa',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
  },
  headerSub: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748b',
    marginTop: 2,
    textAlign: 'center',
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 7,
    paddingHorizontal: 11,
    backgroundColor: '#fff7ed',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#ea580c',
  },
  editBtnCancel: {
    backgroundColor: '#fef2f2',
    borderColor: '#fca5a5',
  },
  editBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#ea580c',
  },
  propSelectorWrap: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#ffedd5',
  },
  propSelectorBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1.5,
    borderColor: '#fed7aa',
  },
  propIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#fff7ed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  propNameText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  switchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#fff7ed',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fed7aa',
  },
  switchPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#ea580c',
  },
  propDropdownMenu: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    marginTop: 8,
    borderWidth: 1.5,
    borderColor: '#fed7aa',
    overflow: 'hidden',
  },
  propDropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#fff7ed',
  },
  propDropdownItemActive: {
    backgroundColor: '#fff7ed',
  },
  propDropdownText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },

  // ─── NO MENU EMPTY STATE ───
  noMenuContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: '#ffffff',
  },
  menuBookCover: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 26,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#fed7aa',
    shadowColor: '#ea580c',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 3,
  },
  coverIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#fff7ed',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#fed7aa',
    marginBottom: 14,
  },
  coverTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#ea580c',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  noMenuHeading: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
    marginBottom: 8,
  },
  noMenuDescription: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 22,
  },
  setupMenuBtn: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#ea580c',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 22,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  setupMenuBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
  },

  // ─── DAY SELECTOR TABS ───
  ribbonContainer: {
    backgroundColor: '#ffffff',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#ffedd5',
  },
  ribbonScroll: {
    paddingHorizontal: 14,
    gap: 8,
  },
  ribbonTab: {
    paddingVertical: 8,
    paddingHorizontal: 15,
    borderRadius: 20,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#fed7aa',
  },
  ribbonTabActive: {
    backgroundColor: '#ea580c',
    borderColor: '#ea580c',
  },
  ribbonTabToday: {
    backgroundColor: '#fff7ed',
    borderColor: '#fb923c',
  },
  ribbonTabText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  ribbonTabTextActive: {
    color: '#ffffff',
    fontWeight: '800',
  },
  ribbonDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#ea580c',
    marginTop: 3,
  },

  // ─── WHITE MENU CARD ───
  bookBody: {
    flex: 1,
    padding: 16,
    backgroundColor: '#ffffff',
  },
  restaurantBookPage: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1.5,
    borderColor: '#fed7aa',
    shadowColor: '#0f172a',
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
  },
  bookPageHeader: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  bookDayTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0f172a',
    textAlign: 'center',
  },
  todayBadge: {
    marginTop: 6,
    backgroundColor: '#fff7ed',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fed7aa',
  },
  bookCuisineSubtitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#ea580c',
    textAlign: 'center',
  },
  bookOrnamentalLine: {
    height: 1,
    backgroundColor: '#ffedd5',
    marginVertical: 14,
  },

  // ─── COURSE SECTIONS ───
  courseSection: {
    paddingVertical: 4,
  },
  courseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
    gap: 8,
  },
  courseTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  courseIconBadge: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
    alignItems: 'center',
    justifyContent: 'center',
  },
  courseTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
  },
  courseTimeBadge: {
    backgroundColor: '#fff7ed',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#fed7aa',
  },
  courseTimeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#ea580c',
  },
  dietBadgeRow: {
    marginBottom: 6,
    marginLeft: 38,
  },
  dietBadgeGreen: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803d',
  },
  dietBadgeOrange: {
    fontSize: 11,
    fontWeight: '700',
    color: '#c2410c',
  },
  dietBadgePurple: {
    fontSize: 11,
    fontWeight: '700',
    color: '#7e22ce',
  },
  dishNamesText: {
    fontSize: 14,
    lineHeight: 22,
    color: '#334155',
    fontWeight: '600',
    marginLeft: 38,
  },
  courseDivider: {
    height: 1,
    backgroundColor: '#fff7ed',
    marginVertical: 12,
  },
  courseInput: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    color: '#0f172a',
    borderWidth: 1.5,
    borderColor: '#fb923c',
    minHeight: 58,
    textAlignVertical: 'top',
  },

  // ─── EDIT & VIEW ACTION CONTROLS ───
  editControlsWrap: {
    marginTop: 14,
    gap: 10,
  },
  autofillBtn: {
    backgroundColor: '#fef3c7',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  autofillBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#92400e',
  },
  saveMenuBtn: {
    backgroundColor: '#ea580c',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    shadowColor: '#ea580c',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  saveMenuBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#ffffff',
  },
  disableMenuBtn: {
    backgroundColor: '#fee2e2',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#fca5a5',
  },
  disableMenuBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#dc2626',
  },
  viewModeActionRow: {
    marginTop: 14,
    gap: 10,
  },
  shareWhatsAppBtn: {
    backgroundColor: '#16a34a',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  shareWhatsAppBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
  },
  editThisDayBtn: {
    backgroundColor: '#ea580c',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  editThisDayBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
  },
  unpublishBtn: {
    backgroundColor: '#f5f5f4',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e7e5e4',
  },
  unpublishBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#78716c',
  },
});
