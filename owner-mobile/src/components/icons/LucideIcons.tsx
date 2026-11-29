import React from 'react';
import Svg, { Path, Circle, Line, Polyline, Polygon, Rect } from 'react-native-svg';

export interface LucideIconProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
}

export const UserPlusIcon: React.FC<LucideIconProps> = ({ size = 20, color = '#10B981', strokeWidth = 1.75 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <Circle cx="9" cy="7" r="4" />
    <Line x1="19" y1="8" x2="19" y2="14" />
    <Line x1="22" y1="11" x2="16" y2="11" />
  </Svg>
);

export const IndianRupeeIcon: React.FC<LucideIconProps> = ({ size = 20, color = '#2563EB', strokeWidth = 1.75 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M6 3h12" />
    <Path d="M6 8h12" />
    <Path d="m6 13 8.5 8" />
    <Path d="M6 13h3a4 4 0 0 0 0-8" />
  </Svg>
);

export const TrendingDownIcon: React.FC<LucideIconProps> = ({ size = 20, color = '#F43F5E', strokeWidth = 1.75 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <Polyline points="22 17 13.5 8.5 8.5 13.5 2 7" />
    <Polyline points="16 17 22 17 22 11" />
  </Svg>
);

export const BarChart3Icon: React.FC<LucideIconProps> = ({ size = 20, color = '#6366F1', strokeWidth = 1.75 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M3 3v18h18" />
    <Path d="M18 17V9" />
    <Path d="M13 17V5" />
    <Path d="M8 17v-3" />
  </Svg>
);

export const UtensilsIcon: React.FC<LucideIconProps> = ({ size = 20, color = '#F59E0B', strokeWidth = 1.75 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M18 2v6a3 3 0 0 1-3 3 3 3 0 0 1-3-3V2" />
    <Path d="M15 11v11" />
    <Path d="M6 2v20" />
    <Path d="M6 6h4a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2H6" />
  </Svg>
);

export const WrenchIcon: React.FC<LucideIconProps> = ({ size = 20, color = '#475569', strokeWidth = 1.75 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
  </Svg>
);

export const IdCardIcon: React.FC<LucideIconProps> = ({ size = 20, color = '#14B8A6', strokeWidth = 1.75 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <Rect width="18" height="14" x="3" y="5" rx="2" />
    <Circle cx="9" cy="11" r="2" />
    <Path d="M15 9h2" />
    <Path d="M15 13h2" />
    <Path d="M7 16a2 2 0 0 1 4 0" />
  </Svg>
);

export const ZapIcon: React.FC<LucideIconProps> = ({ size = 20, color = '#EAB308', strokeWidth = 1.75 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <Polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
  </Svg>
);

export const FileSignatureIcon: React.FC<LucideIconProps> = ({ size = 20, color = '#8B5CF6', strokeWidth = 1.75 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M20 19.5v.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8.5L20 7.5V11" />
    <Path d="M14 2v6h6" />
    <Path d="M18.42 15.61a2.1 2.1 0 1 1 2.97 2.97L16.95 23 13 24l1-3.95 4.42-4.44Z" />
  </Svg>
);

export const BedDoubleIcon: React.FC<LucideIconProps> = ({ size = 20, color = '#0EA5E9', strokeWidth = 1.75 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8" />
    <Path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4" />
    <Path d="M12 4v6" />
    <Path d="M2 18h20" />
  </Svg>
);

export const QrCodeIcon: React.FC<LucideIconProps> = ({ size = 20, color = '#1E293B', strokeWidth = 1.75 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <Rect width="5" height="5" x="3" y="3" rx="1" />
    <Rect width="5" height="5" x="16" y="3" rx="1" />
    <Rect width="5" height="5" x="3" y="16" rx="1" />
    <Path d="M21 16h-3a2 2 0 0 0-2 2v3" />
    <Path d="M21 21v.01" />
    <Path d="M12 7v3a2 2 0 0 1-2 2H7" />
    <Path d="M3 12h.01" />
    <Path d="M12 3h.01" />
    <Path d="M12 16v.01" />
    <Path d="M16 12h1" />
    <Path d="M21 12v.01" />
    <Path d="M12 21v-1" />
  </Svg>
);

export const ScrollTextIcon: React.FC<LucideIconProps> = ({ size = 20, color = '#059669', strokeWidth = 1.75 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M8 21h12a2 2 0 0 0 2-2v-2H10v2a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v3h4" />
    <Path d="M19 17V5a2 2 0 0 0-2-2H4" />
    <Path d="M15 8h-5" />
    <Path d="M15 12h-5" />
  </Svg>
);

export const SmartphoneIcon: React.FC<LucideIconProps> = ({ size = 20, color = '#1E293B', strokeWidth = 1.75 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <Rect width="14" height="20" x="5" y="2" rx="2" ry="2" />
    <Path d="M12 18h.01" />
  </Svg>
);
