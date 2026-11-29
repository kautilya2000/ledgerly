import {
  ArrowDownLeft,
  Briefcase,
  Car,
  CircleDashed,
  Clapperboard,
  Fuel,
  GraduationCap,
  HeartPulse,
  House,
  Pill,
  Plane,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Utensils,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react-native';

/**
 * lucide icons that categories may reference by name (categories.icon in SQL).
 * A static map keeps the bundle small — only these icons ship.
 */
export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  ArrowDownLeft,
  Briefcase,
  Car,
  CircleDashed,
  Clapperboard,
  Fuel,
  GraduationCap,
  HeartPulse,
  Home: House,
  House,
  Pill,
  Plane,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Utensils,
  Wallet,
  Zap,
};

export function iconByName(name: string | null | undefined): LucideIcon | undefined {
  return name ? CATEGORY_ICONS[name] : undefined;
}
