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
  return <Text className="mb-8 text-sm font-semibold text-gold">Goal Planner</Text>;
}

export function Title({ children }: { children: ReactNode }) {
  return (
    <Text accessibilityRole="header" className="mb-3 text-3xl font-semibold tracking-tight text-text">
      {children}
    </Text>
  );
}

export function Body({ children }: { children: ReactNode }) {
  return <Text className="mb-6 text-base text-muted">{children}</Text>;
}

interface FieldProps extends Omit<TextInputProps, "className" | "placeholderTextColor"> {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
}

export function Field({ label, hint, error, ...input }: FieldProps) {
  return (
    <View className="gap-1.5">
      <Text className="text-sm font-medium text-text">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        className={`min-h-12 rounded-xl border bg-surface px-3.5 text-base text-text ${error ? "border-accent" : "border-line"}`}
        placeholderClassName="text-faint"
        {...input}
      />
      {error ? (
        <Text accessibilityRole="alert" className="text-sm text-accent-text">
          {error}
        </Text>
      ) : hint ? (
        <Text className="text-sm text-faint">{hint}</Text>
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
        <Text className={`text-base font-semibold ${primary ? "text-on-accent" : "text-text"}`}>{children}</Text>
      )}
    </Pressable>
  );
}

export function TextLink({ children, onPress }: { children: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} hitSlop={12} className="min-h-11 justify-center">
      <Text className="text-sm text-accent-text underline">{children}</Text>
    </Pressable>
  );
}

export function FormError({ children }: { children: string | null }) {
  if (!children) return null;
  return (
    <Text accessibilityRole="alert" className="text-sm text-accent-text">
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
