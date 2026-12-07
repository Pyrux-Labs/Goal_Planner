import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View, type TextInputProps } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export function Screen({ children, centered = false }: { children: ReactNode; centered?: boolean }) {
  return (
    <SafeAreaView className={`flex-1 bg-bg px-4 ${centered ? "justify-center" : ""}`}>
      <View className="mx-auto w-full max-w-sm flex-1 justify-center">{children}</View>
    </SafeAreaView>
  );
}

export function Brand() {
  return <Text className="font-sans mb-8 text-sm font-semibold text-gold">Goal Planner</Text>;
}

export function Title({ children }: { children: ReactNode }) {
  return (
    <Text accessibilityRole="header" className="font-sans mb-3 text-3xl font-semibold tracking-tight text-text">
      {children}
    </Text>
  );
}

export function Body({ children }: { children: ReactNode }) {
  return <Text className="font-sans mb-6 text-base text-muted">{children}</Text>;
}

interface FieldProps extends Omit<TextInputProps, "className" | "placeholderTextColor"> {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
}

export function Field({ label, hint, error, ...input }: FieldProps) {
  return (
    <View className="gap-1.5">
      <Text className="font-sans text-sm font-medium text-text">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        className={`font-sans min-h-12 rounded-xl border bg-surface px-3.5 text-base text-text ${error ? "border-accent" : "border-line"}`}
        placeholderClassName="text-faint"
        {...input}
      />
      {error ? (
        <Text accessibilityRole="alert" className="font-sans text-sm text-accent-text">
          {error}
        </Text>
      ) : hint ? (
        <Text className="font-sans text-sm text-faint">{hint}</Text>
      ) : null}
    </View>
  );
}

interface ButtonProps {
  children: string;
  onPress: () => void;
  busy?: boolean;
  variant?: "primary" | "ghost";
}

export function Button({ children, onPress, busy = false, variant = "primary" }: ButtonProps) {
  const primary = variant === "primary";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={onPress}
      className={`min-h-12 items-center justify-center rounded-xl px-4 active:opacity-80 ${primary ? "bg-accent" : "border border-line"}`}
    >
      {busy ? (
        <ActivityIndicator className={primary ? "text-on-accent" : "text-muted"} />
      ) : (
        <Text className={`font-sans text-base font-semibold ${primary ? "text-on-accent" : "text-text"}`}>{children}</Text>
      )}
    </Pressable>
  );
}

export function TextLink({ children, onPress }: { children: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} hitSlop={12} className="min-h-11 justify-center">
      <Text className="font-sans text-sm text-accent-text underline">{children}</Text>
    </Pressable>
  );
}

export function FormError({ children }: { children: string | null }) {
  if (!children) return null;
  return (
    <Text accessibilityRole="alert" className="font-sans text-sm text-accent-text">
      {children}
    </Text>
  );
}

export function Loading() {
  return (
    <View className="flex-1 items-center justify-center bg-bg">
      <ActivityIndicator className="text-accent" />
    </View>
  );
}

// Static class list so the NativeWind compiler sees every width (no inline styles).
const WIDTHS = [
  "w-0", "w-[5%]", "w-[10%]", "w-[15%]", "w-[20%]", "w-[25%]", "w-[30%]", "w-[35%]", "w-[40%]", "w-[45%]", "w-[50%]",
  "w-[55%]", "w-[60%]", "w-[65%]", "w-[70%]", "w-[75%]", "w-[80%]", "w-[85%]", "w-[90%]", "w-[95%]", "w-full",
] as const;

/** Horizontal bar for a 0..1 ratio, rounded to 5% steps. */
export function ProgressBar({ ratio, color = "bg-accent", label }: { ratio: number; color?: string; label: string }) {
  const step = Math.round(Math.min(1, Math.max(0, ratio)) * 20);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(ratio * 100) }}
      className="h-2 w-full overflow-hidden rounded-full bg-raised"
    >
      <View className={`h-full rounded-full ${color} ${WIDTHS[step] ?? "w-0"}`} />
    </View>
  );
}

/** Title row with previous/next buttons (month or week pagers). */
export function Pager({ title, prevLabel, nextLabel, onPrev, onNext }: { title: string; prevLabel: string; nextLabel: string; onPrev: () => void; onNext: () => void }) {
  return (
    <View className="flex-row items-center justify-between px-2">
      <Pressable accessibilityRole="button" accessibilityLabel={prevLabel} onPress={onPrev} className="size-11 items-center justify-center">
        <Text className="font-sans text-2xl text-muted">‹</Text>
      </Pressable>
      <Text accessibilityRole="header" className="font-sans flex-1 text-center text-xl font-semibold text-text">
        {title}
      </Text>
      <Pressable accessibilityRole="button" accessibilityLabel={nextLabel} onPress={onNext} className="size-11 items-center justify-center">
        <Text className="font-sans text-2xl text-muted">›</Text>
      </Pressable>
    </View>
  );
}

export function SectionTitle({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" className="font-sans text-xs font-semibold uppercase tracking-wider text-faint">
      {children}
    </Text>
  );
}
