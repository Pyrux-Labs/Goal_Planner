import { DEFAULT_GOAL_ICON, isGoalIcon, type GoalIcon as GoalIconName } from "@gp/core";
import {
  Apple, Baby, Bike, BookOpen, Brain, Briefcase, Camera, Code, Coffee, Coins, Dog, Droplet, Dumbbell, Flame,
  Footprints, GraduationCap, Guitar, HandHeart, Heart, HeartPulse, House, Languages, Laptop, Lightbulb, Map,
  Moon, Mountain, Music, Palette, PenLine, PenTool, PiggyBank, Plane, Presentation, Rocket, Sparkles, Sprout,
  Star, Sun, Target, TrendingUp, Trophy, Users, Utensils, Wallet, type LucideIcon,
} from "lucide-react";
import { goalBg, goalSoftBg, goalText } from "@/lib/goal-colors";

export const GOAL_ICON_COMPONENTS: Record<GoalIconName, LucideIcon> = {
  "heart-pulse": HeartPulse, dumbbell: Dumbbell, bike: Bike, footprints: Footprints, apple: Apple, droplet: Droplet,
  moon: Moon, brain: Brain, "book-open": BookOpen, "graduation-cap": GraduationCap, languages: Languages,
  "pen-line": PenLine, lightbulb: Lightbulb, briefcase: Briefcase, laptop: Laptop, code: Code, rocket: Rocket,
  presentation: Presentation, "piggy-bank": PiggyBank, wallet: Wallet, "trending-up": TrendingUp, coins: Coins,
  palette: Palette, music: Music, camera: Camera, guitar: Guitar, "pen-tool": PenTool, users: Users, heart: Heart,
  baby: Baby, dog: Dog, "hand-heart": HandHeart, house: House, sprout: Sprout, utensils: Utensils, coffee: Coffee,
  sun: Sun, plane: Plane, mountain: Mountain, map: Map, target: Target, trophy: Trophy, star: Star, flame: Flame,
  sparkles: Sparkles,
};

export function goalIconComponent(name: string): LucideIcon {
  return GOAL_ICON_COMPONENTS[isGoalIcon(name) ? name : DEFAULT_GOAL_ICON];
}

const TILE = {
  xs: { box: "size-6 rounded-md", icon: "size-3.5" },
  sm: { box: "size-8 rounded-lg", icon: "size-4" },
  md: { box: "size-11 rounded-control", icon: "size-5" },
  lg: { box: "size-14 rounded-panel", icon: "size-7" },
} as const;

/**
 * A goal's icon on a tile tinted with its color. "solid" fills the tile with
 * the color (goal cards); "soft" tints it (lists, chips).
 */
export function GoalIcon({
  icon,
  color,
  size = "sm",
  tone = "soft",
}: {
  icon: string;
  color: string | null;
  size?: keyof typeof TILE;
  tone?: "soft" | "solid";
}) {
  const Icon = GOAL_ICON_COMPONENTS[isGoalIcon(icon) ? icon : DEFAULT_GOAL_ICON];
  const t = TILE[size];
  const surface = tone === "solid" ? `${goalBg(color)} text-on-accent` : `${goalSoftBg(color)} ${goalText(color)}`;
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center ${t.box} ${surface}`}>
      <Icon className={t.icon} strokeWidth={1.9} />
    </span>
  );
}
