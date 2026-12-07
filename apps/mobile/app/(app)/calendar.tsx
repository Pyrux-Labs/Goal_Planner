import { parseDate, startOfWeek, type AgendaDay, type Temporal } from "@gp/core";
import { Suspense, use, useState, useTransition } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { Loading, Pager, SectionTitle } from "@/components/ui";
import { loadRange, today as todayOf, type Profile } from "@/lib/agenda";
import { goalBg } from "@/lib/goal-colors";
import { dayTitle, monthTitle, weekdayName } from "@/lib/months";
import { useProfile } from "@/lib/profile-context";

interface Request {
  month: Temporal.PlainYearMonth;
  promise: Promise<AgendaDay[]>;
}

/** Whole weeks covering the month, starting on the user's first weekday. */
function gridOf(profile: Profile, month: Temporal.PlainYearMonth) {
  const from = startOfWeek(month.toPlainDate({ day: 1 }), profile.weekStart);
  const last = month.toPlainDate({ day: month.daysInMonth });
  const weeks = Math.ceil((from.until(last).days + 1) / 7);
  return { from, to: from.add({ days: weeks * 7 - 1 }) };
}

function requestFor(profile: Profile, month: Temporal.PlainYearMonth): Request {
  const { from, to } = gridOf(profile, month);
  return { month, promise: loadRange(profile, from, to) };
}

export default function CalendarScreen() {
  const profile = useProfile();
  const t = useTranslations("calendar");
  const today = todayOf(profile);
  const [request, setRequest] = useState<Request>(() => requestFor(profile, today.toPlainYearMonth()));
  const [selected, setSelected] = useState(today.toString());
  const [refreshing, startTransition] = useTransition();
  const open = (month: Temporal.PlainYearMonth) => {
    startTransition(() => {
      setRequest(requestFor(profile, month));
      setSelected((month.equals(today.toPlainYearMonth()) ? today : month.toPlainDate({ day: 1 })).toString());
    });
  };
  return (
    <SafeAreaView className="flex-1 bg-bg">
      <Text accessibilityRole="header" className="font-sans px-4 pt-3 text-2xl font-semibold text-text">
        {t("title")}
      </Text>
      <Pager
        title={monthTitle(request.month)}
        prevLabel={t("prevMonth")}
        nextLabel={t("nextMonth")}
        onPrev={() => { open(request.month.subtract({ months: 1 })); }}
        onNext={() => { open(request.month.add({ months: 1 })); }}
      />
      <Suspense fallback={<Loading />}>
        <Month request={request} today={today.toString()} selected={selected} onSelect={setSelected} refreshing={refreshing} onRefresh={() => { open(request.month); }} />
      </Suspense>
    </SafeAreaView>
  );
}

interface MonthProps {
  request: Request;
  today: string;
  selected: string;
  onSelect: (date: string) => void;
  refreshing: boolean;
  onRefresh: () => void;
}

function Month({ request, today, selected, onSelect, refreshing, onRefresh }: MonthProps) {
  const t = useTranslations("calendar");
  const tt = useTranslations("today");
  const profile = useProfile();
  const days = use(request.promise);
  const monthKey = request.month.toString();
  const day = days.find((d) => d.date === selected);
  const weekdays = Array.from({ length: 7 }, (_, i) => ((profile.weekStart - 1 + i) % 7) + 1);
  const items = day ? [...day.habits, ...day.agenda] : [];
  return (
    <ScrollView className="flex-1" contentContainerClassName="gap-6 px-4 pb-8" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
      <View>
        <View className="flex-row">
          {weekdays.map((w) => (
            <Text key={w} className="font-sans basis-[14.2857%] py-1 text-center text-xs text-faint">
              {weekdayName(w, "narrow")}
            </Text>
          ))}
        </View>
        <View className="flex-row flex-wrap">
          {days.map((d) => {
            const inMonth = d.date.startsWith(monthKey);
            const isSelected = d.date === selected;
            const count = d.habits.length + d.agenda.length;
            return (
              <Pressable
                key={d.date}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`${dayTitle(parseDate(d.date))}: ${t("dayItems", { count })}`}
                onPress={() => { onSelect(d.date); }}
                className={`basis-[14.2857%] min-h-12 items-center justify-center gap-1 rounded-xl ${isSelected ? "bg-raised" : ""}`}
              >
                <Text
                  className={`font-sans text-sm ${d.date === today ? "font-bold text-accent-text" : inMonth ? "text-text" : "text-faint"}`}
                >
                  {String(Number(d.date.slice(8)))}
                </Text>
                <View className={`size-1.5 rounded-full ${count === 0 ? "" : d.total > 0 && d.done === d.total ? "bg-sage" : "bg-accent"}`} />
              </Pressable>
            );
          })}
        </View>
      </View>
      <View className="gap-2">
        <SectionTitle>{dayTitle(parseDate(selected))}</SectionTitle>
        {items.length === 0 ? <Text className="font-sans text-muted">{tt("emptyBody")}</Text> : null}
        {items.map((item) => (
          <View key={item.key} className="min-h-12 flex-row items-center gap-3 rounded-2xl bg-surface px-4 py-3">
            <View className={`size-2.5 rounded-full ${item.goal ? goalBg(item.goal.color) : "bg-ghost"}`} />
            <Text className={`font-sans flex-1 text-base ${item.done ? "text-muted line-through" : "text-text"}`}>{item.title}</Text>
            <Text className="font-mono text-sm text-faint">{item.allDay ? (item.kind === "habit" ? "" : t("allDay")) : (item.time ?? "")}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
