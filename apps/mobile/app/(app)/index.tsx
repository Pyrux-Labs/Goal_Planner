import { parseDate, type AgendaDay, type AgendaItem, type Temporal } from "@gp/core";
import { Suspense, use, type ReactNode, useOptimistic, useState, useTransition } from "react";
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { Button, Loading } from "@/components/ui";
import { today as todayOf } from "@/lib/agenda";
import { fetchDay, type DayResult } from "@/lib/day-cache";
import { applyOps } from "@/lib/day-ops";
import { save } from "@/lib/entries";
import { locale } from "@/lib/i18n";
import { dayTitle } from "@/lib/months";
import { useProfile } from "@/lib/profile-context";
import { launchDate } from "@/lib/push";
import type { QueueOp } from "@/lib/queue-core";
import { quickAdd } from "@/lib/quick-add";

interface Request {
  date: Temporal.PlainDate;
  promise: Promise<DayResult>;
}

export default function TodayRoute() {
  // "?d=" comes from a tapped reminder; a new one remounts the screen on that day.
  const { d } = useLocalSearchParams<{ d?: string }>();
  return <TodayScreen key={d ?? "today"} initial={d ?? launchDate()} />;
}

function TodayScreen({ initial }: { initial: string | null }) {
  const profile = useProfile();
  const t = useTranslations("today");
  const [request, setRequest] = useState<Request>(() => {
    const date = initialDate(initial) ?? todayOf(profile);
    return { date, promise: fetchDay(profile, date) };
  });
  const [isPending, startTransition] = useTransition();

  // Navigation and refreshes keep the current day on screen until the next one is ready.
  const open = (date: Temporal.PlainDate) => { startTransition(() => { setRequest({ date, promise: fetchDay(profile, date) }); }); };
  const refresh = () => { open(request.date); };
  const isToday = request.date.equals(todayOf(profile));

  return (
    <SafeAreaView className="flex-1 bg-bg">
      <View className="flex-row items-center justify-between px-4 pt-2">
        <Text className="font-sans text-sm font-semibold text-gold">Goal Planner</Text>
        {isToday ? null : (
          <Pressable accessibilityRole="button" onPress={() => { open(todayOf(profile)); }} hitSlop={12} className="min-h-11 justify-center">
            <Text className="font-sans text-sm text-accent-text">{t("backToday")}</Text>
          </Pressable>
        )}
      </View>
      <View className="flex-row items-center justify-between px-2">
        <Pressable accessibilityRole="button" accessibilityLabel="‹" onPress={() => { open(request.date.subtract({ days: 1 })); }} className="size-11 items-center justify-center">
          <Text className="font-sans text-2xl text-muted">‹</Text>
        </Pressable>
        <Text accessibilityRole="header" className="font-sans flex-1 text-center text-xl font-semibold text-text">
          {dayTitle(request.date)}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="›" onPress={() => { open(request.date.add({ days: 1 })); }} className="size-11 items-center justify-center">
          <Text className="font-sans text-2xl text-muted">›</Text>
        </Pressable>
      </View>
      <Suspense fallback={<Loading />}>
        <Day request={request} refreshing={isPending} onRefresh={refresh} />
      </Suspense>
    </SafeAreaView>
  );
}

function initialDate(value: string | null): Temporal.PlainDate | null {
  if (!value) return null;
  try {
    return parseDate(value);
  } catch {
    return null;
  }
}

interface DayProps {
  request: Request;
  refreshing: boolean;
  onRefresh: () => void;
}

function Day({ request, refreshing, onRefresh }: DayProps) {
  const t = useTranslations("today");
  const te = useTranslations("errors");
  const profile = useProfile();
  const { day, offline } = use(request.promise);
  const [queued, setQueued] = useState<QueueOp[]>([]);
  const [shown, applyOptimistic] = useOptimistic<AgendaDay, QueueOp>(applyOps(day, queued), (state, op) => applyOps(state, [op]));
  const [notice, setNotice] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function change(op: QueueOp) {
    startTransition(async () => {
      applyOptimistic(op);
      const result = await save(op);
      if (result === "queued") {
        setQueued((list) => [...list.filter((o) => o.itemId !== op.itemId || o.occurrence !== op.occurrence), op]);
        setNotice(t("savedOffline"));
      } else if (result === "failed") {
        setNotice(t("saveFailed"));
      } else {
        setNotice(null);
        onRefresh();
      }
    });
  }

  async function add(text: string): Promise<boolean> {
    try {
      await quickAdd(text, locale, parseDate(day.date), profile.timeZone);
      onRefresh();
      return true;
    } catch {
      setNotice(te("unknown"));
      return false;
    }
  }

  const empty = shown.habits.length === 0 && shown.agenda.length === 0;

  return (
    <ScrollView
      className="flex-1"
      contentContainerClassName="gap-6 px-4 pb-8 pt-2"
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      {shown.total > 0 ? <Text className="font-sans text-center text-sm text-muted">{t("progress", { done: shown.done, total: shown.total })}</Text> : null}
      {offline || notice ? (
        <Text accessibilityLiveRegion="polite" className="font-sans rounded-xl bg-raised p-3 text-sm text-muted">
          {notice ?? t("errorBody")}
        </Text>
      ) : null}
      {empty ? (
        <View className="gap-2 rounded-2xl bg-surface p-5">
          <Text className="font-sans text-lg font-semibold text-text">{t("emptyTitle")}</Text>
          <Text className="font-sans text-muted">{t("emptyBody")}</Text>
        </View>
      ) : null}
      {shown.habits.length > 0 ? (
        <Section title={t("habits")}>
          {shown.habits.map((item) => (
            <Row key={item.key} item={item} onChange={change} />
          ))}
        </Section>
      ) : null}
      {shown.agenda.length > 0 ? (
        <Section title={t("agenda")}>
          {shown.agenda.map((item) => (
            <Row key={item.key} item={item} onChange={change} />
          ))}
        </Section>
      ) : null}
      <QuickAdd onAdd={add} />
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-2">
      <Text accessibilityRole="header" className="font-sans text-xs font-semibold uppercase tracking-wider text-faint">
        {title}
      </Text>
      {children}
    </View>
  );
}

function Row({ item, onChange }: { item: AgendaItem; onChange: (op: QueueOp) => void }) {
  const t = useTranslations("today");
  const time = item.allDay ? (item.kind === "habit" ? null : t("allDay")) : item.time;
  return (
    <View className="min-h-14 flex-row items-center gap-3 rounded-2xl bg-surface px-4 py-3">
      {item.kind === "event" ? null : item.measure === "value" ? null : (
        <Pressable
          role="checkbox"
          aria-checked={item.done}
          accessibilityLabel={item.done ? t("markUndone", { title: item.title }) : t("markDone", { title: item.title })}
          onPress={() => { onChange({ itemId: item.itemId, occurrence: item.occurrence, kind: "entry", done: !item.done }); }}
          hitSlop={8}
          className={`size-7 items-center justify-center rounded-lg border ${item.done ? "border-accent bg-accent" : "border-ghost"}`}
        >
          {item.done ? <Text className="font-sans font-bold text-on-accent">✓</Text> : null}
        </Pressable>
      )}
      <View className="flex-1">
        <Text className={`font-sans text-base ${item.done ? "text-muted line-through" : "text-text"}`}>{item.title}</Text>
        {time ? <Text className="font-sans text-sm text-faint">{time}</Text> : null}
        {item.dailyTarget !== null ? (
          <Text className="font-sans text-sm text-faint">{t("target", { op: t(item.targetOp), value: `${String(item.dailyTarget)}${item.unit ? ` ${item.unit}` : ""}` })}</Text>
        ) : null}
      </View>
      {item.kind !== "event" && item.measure === "value" ? <ValueEntry item={item} onChange={onChange} /> : null}
    </View>
  );
}

function ValueEntry({ item, onChange }: { item: AgendaItem; onChange: (op: QueueOp) => void }) {
  const t = useTranslations("today");
  const [text, setText] = useState(item.value === null ? "" : String(item.value));
  function commit() {
    const trimmed = text.trim().replace(",", ".");
    const value = trimmed === "" ? null : Number(trimmed);
    if (value !== null && !Number.isFinite(value)) return;
    if (value === item.value) return;
    onChange({ itemId: item.itemId, occurrence: item.occurrence, kind: "value", value });
  }
  return (
    <View className="flex-row items-center gap-1.5">
      <TextInput
        accessibilityLabel={t("logValue", { title: item.title })}
        value={text}
        onChangeText={setText}
        onEndEditing={commit}
        onSubmitEditing={commit}
        keyboardType="decimal-pad"
        returnKeyType="done"
        className={`font-sans min-h-11 w-20 rounded-xl border bg-raised px-2 text-right text-base text-text ${item.done ? "border-accent" : "border-line"}`}
      />
      {item.unit ? <Text className="font-sans text-sm text-muted">{item.unit}</Text> : null}
    </View>
  );
}

function QuickAdd({ onAdd }: { onAdd: (text: string) => Promise<boolean> }) {
  const t = useTranslations("quickAdd");
  const [text, setText] = useState("");
  const [busy, startTransition] = useTransition();
  const submit = () => {
    if (!text.trim()) return;
    startTransition(async () => {
      if (await onAdd(text)) setText("");
    });
  };
  return (
    <View className="gap-2">
      <TextInput
        accessibilityLabel={t("hint")}
        placeholder={t("placeholder")}
        placeholderClassName="text-faint"
        value={text}
        onChangeText={setText}
        onSubmitEditing={() => { submit(); }}
        returnKeyType="done"
        className="font-sans min-h-12 rounded-xl border border-line bg-surface px-3.5 text-base text-text"
      />
      {text.trim() ? (
        <Button busy={busy} onPress={() => { submit(); }}>
          {t("open")}
        </Button>
      ) : null}
    </View>
  );
}

export function ErrorBoundary({ retry }: { error: Error; retry: () => Promise<void> }) {
  return <DayError retry={retry} />;
}

function DayError({ retry }: { retry: () => Promise<void> }) {
  const t = useTranslations("today");
  return (
    <SafeAreaView className="flex-1 justify-center gap-3 bg-bg px-4">
      <Text className="font-sans text-xl font-semibold text-text">{t("errorTitle")}</Text>
      <Text className="font-sans text-muted">{t("errorBody")}</Text>
      <Button onPress={() => void retry()}>{t("retry")}</Button>
    </SafeAreaView>
  );
}
