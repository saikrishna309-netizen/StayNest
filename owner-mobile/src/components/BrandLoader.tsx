import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Image,
  Modal,
  Platform,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

const STAYNESTS_LOGO = require('../../assets/icon.png');

export const BRAND_LOADER_COLORS = {
  primary: '#F97316',
  deepAccent: '#EA580C',
  softTint: '#FFF7ED',
  peachBorder: '#FFEDD5',
  surfaceLight: '#FFFFFF',
  surfaceDark: '#0F172A',
  textPrimary: '#1E293B',
  textMuted: '#64748B',
  overlayBackdrop: 'rgba(15, 23, 42, 0.45)',
};

export interface BrandLoaderProps {
  variant?: 'fullScreen' | 'overlay' | 'inline';
  message?: string;
  visible?: boolean;
  color?: string;
  dark?: boolean;
  style?: ViewStyle;
}

const OrbitingOrangeSpinner: React.FC<{ size?: number }> = ({ size = 216 }) => {
  const spinAnim = useRef(new Animated.Value(0)).current;
  const spinReverseAnim = useRef(new Animated.Value(0)).current;
  const tilt3dAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(0.95)).current;
  const haloAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const spinLoop = Animated.loop(
      Animated.timing(spinAnim, {
        toValue: 1,
        duration: 1800,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );

    const spinReverseLoop = Animated.loop(
      Animated.timing(spinReverseAnim, {
        toValue: 1,
        duration: 2400,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );

    const tilt3dLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(tilt3dAnim, {
          toValue: 1,
          duration: 1500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(tilt3dAnim, {
          toValue: 2,
          duration: 1500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.08,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.95,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    const haloLoop = Animated.loop(
      Animated.timing(haloAnim, {
        toValue: 1,
        duration: 1800,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      })
    );

    spinLoop.start();
    spinReverseLoop.start();
    tilt3dLoop.start();
    pulseLoop.start();
    haloLoop.start();

    return () => {
      spinLoop.stop();
      spinReverseLoop.stop();
      tilt3dLoop.stop();
      pulseLoop.stop();
      haloLoop.stop();
    };
  }, [spinAnim, spinReverseAnim, tilt3dAnim, pulseAnim, haloAnim]);

  const rotate = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const rotateReverse = spinReverseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['360deg', '0deg'],
  });

  const rotateY3D = tilt3dAnim.interpolate({
    inputRange: [0, 0.5, 1, 1.5, 2],
    outputRange: ['0deg', '26deg', '0deg', '-26deg', '0deg'],
  });

  const rotateX3D = tilt3dAnim.interpolate({
    inputRange: [0, 0.5, 1, 1.5, 2],
    outputRange: ['8deg', '-10deg', '8deg', '-10deg', '8deg'],
  });

  const floatY = tilt3dAnim.interpolate({
    inputRange: [0, 1, 2],
    outputRange: [0, -10, 0],
  });

  const haloScale = haloAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.92, 1.58],
  });

  const haloOpacity = haloAnim.interpolate({
    inputRange: [0, 0.2, 1],
    outputRange: [0, 0.48, 0],
  });

  const strokeWidth = 4.5;
  const r = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * r;
  const arcLength = circumference * 0.44;
  const innerSize = size - 14;
  const innerR = (innerSize - 6) / 2;
  const innerCirc = 2 * Math.PI * innerR;

  return (
    <View style={{ width: size * 1.45, height: size * 1.45, alignItems: 'center', justifyContent: 'center' }}>
      {/* Outer Expanding Ripple Halo */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 2.5,
          borderColor: BRAND_LOADER_COLORS.primary,
          opacity: haloOpacity,
          transform: [{ scale: haloScale }],
        }}
      />

      {/* 3D Floating & Tilting StayNests Logo Medallion */}
      <Animated.View
        style={[
          styles.badgeGlow,
          {
            width: size - 30,
            height: size - 30,
            borderRadius: (size - 30) / 2,
            backgroundColor: '#FFFFFF',
            shadowOpacity: 0.32,
            shadowRadius: 28,
            elevation: 14,
            transform: [
              { perspective: 900 },
              { translateY: floatY },
              { rotateY: rotateY3D },
              { rotateX: rotateX3D },
              { scale: pulseAnim },
            ],
          },
        ]}
      >
        <Image
          source={STAYNESTS_LOGO}
          fadeDuration={0}
          style={{
            width: Math.round(size * 0.68),
            height: Math.round(size * 0.68),
            borderRadius: Math.round(size * 0.18),
          }}
          resizeMode="contain"
        />
      </Animated.View>

      {/* Outer Orbiting Gradient Ring */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          width: size,
          height: size,
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ rotate }],
        }}
      >
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <Defs>
            <LinearGradient id="stayNestsOrangeArc" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor={BRAND_LOADER_COLORS.primary} stopOpacity="1" />
              <Stop offset="65%" stopColor="#FB923C" stopOpacity="0.7" />
              <Stop offset="100%" stopColor={BRAND_LOADER_COLORS.deepAccent} stopOpacity="0.08" />
            </LinearGradient>
          </Defs>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={BRAND_LOADER_COLORS.peachBorder}
            strokeWidth={strokeWidth}
            fill="none"
          />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke="url(#stayNestsOrangeArc)"
            strokeWidth={strokeWidth}
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeLinecap="round"
            fill="none"
          />
        </Svg>
      </Animated.View>

      {/* Inner Counter-Rotating Gold Ring */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          width: innerSize,
          height: innerSize,
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ rotate: rotateReverse }],
        }}
      >
        <Svg width={innerSize} height={innerSize} viewBox={`0 0 ${innerSize} ${innerSize}`}>
          <Circle
            cx={innerSize / 2}
            cy={innerSize / 2}
            r={innerR}
            stroke="#FDBA74"
            strokeWidth={2}
            strokeDasharray={`${innerCirc * 0.25} ${innerCirc}`}
            strokeLinecap="round"
            fill="none"
          />
        </Svg>
      </Animated.View>
    </View>
  );
};

const InlineDotWave: React.FC<{ color: string }> = ({ color }) => {
  const dots = [
    useRef(new Animated.Value(0)).current,
    useRef(new Animated.Value(0)).current,
    useRef(new Animated.Value(0)).current,
  ];

  useEffect(() => {
    const animations = dots.map((anim, index) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(index * 130),
          Animated.timing(anim, {
            toValue: -5,
            duration: 240,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0,
            duration: 240,
            easing: Easing.in(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.delay((2 - index) * 130 + 180),
        ])
      )
    );

    animations.forEach((a) => a.start());
    return () => animations.forEach((a) => a.stop());
  }, []);

  return (
    <View style={styles.inlineRow}>
      {dots.map((anim, i) => (
        <Animated.View
          key={`dot-${i}`}
          style={[
            styles.inlineDot,
            { backgroundColor: color, transform: [{ translateY: anim }] },
          ]}
        />
      ))}
    </View>
  );
};

export const BrandLoader: React.FC<BrandLoaderProps> = ({
  variant = 'inline',
  message,
  visible = true,
  color = BRAND_LOADER_COLORS.primary,
  dark = false,
  style,
}) => {
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    fadeAnim.setValue(0);
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.ease),
      useNativeDriver: true,
    }).start();
  }, [visible, message, fadeAnim]);

  if (!visible) return null;

  if (variant === 'inline') {
    return (
      <View style={[styles.inlineWrap, style]}>
        <InlineDotWave color={color} />
        {message ? (
          <Text style={[styles.inlineMsg, { color: color === '#FFFFFF' ? '#FFFFFF' : BRAND_LOADER_COLORS.textMuted }]}>
            {message}
          </Text>
        ) : null}
      </View>
    );
  }

  if (variant === 'fullScreen') {
    return (
      <View
        style={[
          styles.fullScreenWrap,
          { backgroundColor: dark ? BRAND_LOADER_COLORS.surfaceDark : BRAND_LOADER_COLORS.surfaceLight },
          style,
        ]}
      >
        <Animated.View style={[styles.centerBlock, { opacity: fadeAnim }]}>
          <OrbitingOrangeSpinner size={216} />
          <Text style={[styles.brandWordmark, { fontSize: 30, marginTop: 14 }, dark && { color: '#F8FAFC' }]}>StayNests</Text>
          <Text style={[styles.statusMessage, { fontSize: 14.5 }, dark && { color: '#94A3B8' }]}>
            {message || 'Preparing your StayNests experience...'}
          </Text>
          <View style={{ marginTop: 18 }}>
            <InlineDotWave color={BRAND_LOADER_COLORS.primary} />
          </View>
        </Animated.View>
      </View>
    );
  }

  // variant === 'overlay'
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={styles.overlayBackdrop}>
        <Animated.View
          style={[
            styles.overlayCard,
            dark && { backgroundColor: BRAND_LOADER_COLORS.surfaceDark, borderColor: '#1E293B' },
            { opacity: fadeAnim },
          ]}
        >
          <OrbitingOrangeSpinner size={72} />
          <Text style={[styles.overlayTitle, dark && { color: '#F8FAFC' }]}>
            {message || 'Saving changes...'}
          </Text>
          <Text style={[styles.overlaySub, dark && { color: '#94A3B8' }]}>
            Please wait a moment
          </Text>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  fullScreenWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  centerBlock: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeGlow: {
    backgroundColor: BRAND_LOADER_COLORS.softTint,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: BRAND_LOADER_COLORS.peachBorder,
    shadowColor: BRAND_LOADER_COLORS.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
    elevation: 6,
  },
  brandWordmark: {
    marginTop: 18,
    fontSize: 20,
    fontWeight: '800',
    color: BRAND_LOADER_COLORS.textPrimary,
    letterSpacing: 0.3,
  },
  statusMessage: {
    marginTop: 6,
    fontSize: 13.5,
    fontWeight: '600',
    color: BRAND_LOADER_COLORS.textMuted,
    textAlign: 'center',
  },
  overlayBackdrop: {
    flex: 1,
    backgroundColor: BRAND_LOADER_COLORS.overlayBackdrop,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(6px)' } as any) : {}),
  },
  overlayCard: {
    width: '100%',
    maxWidth: 290,
    backgroundColor: BRAND_LOADER_COLORS.surfaceLight,
    borderRadius: 20,
    paddingVertical: 26,
    paddingHorizontal: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: BRAND_LOADER_COLORS.peachBorder,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.18,
    shadowRadius: 26,
    elevation: 12,
  },
  overlayTitle: {
    marginTop: 16,
    fontSize: 15,
    fontWeight: '700',
    color: BRAND_LOADER_COLORS.textPrimary,
    textAlign: 'center',
  },
  overlaySub: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: '500',
    color: BRAND_LOADER_COLORS.textMuted,
    textAlign: 'center',
  },
  inlineWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 18,
  },
  inlineDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  inlineMsg: {
    fontSize: 12.5,
    fontWeight: '600',
  },
});
