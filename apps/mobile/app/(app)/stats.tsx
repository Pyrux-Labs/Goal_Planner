import { periodStats, toOccurrences, type PeriodStats, type Temporal } from "@gp/core";
import { Suspense, use, useState, useTransition } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { Loading, Pager, ProgressBar, SectionTitle } from "@/components/ui";
import { loadRange, today as todayOf, type Profile } from "@/lib/agenda";
import { monthTitle, weekdayName } from "@/lib/months";
import { useProfile } from "@/lib/profile-context";

interface Request {
  month: Temporal.PlainYearMonth;
  promise: Promise<PeriodStats>;
}

const pct = (n: number) => `${String(Math.round(n * 100))}%`;

async function monthStats(profile: Profile, month: Temporal.PlainYearMonth): Promise<PeriodStats> {
  const from = month.toPlainDate({ day: 1 });
  const to = month.toPlainDate({ day: month.daysInMonth });
  // 90 days of history so streaks don't restart on the 1st (same as the web).
  const days = await loadRange(profile, from.subtract({ days: 90 }), to);
  return periodStats({ occurrences: toOccurrences(days), from, to, today: todayOf(profile) });
}

export default function StatsScreen() {
  const profile = useProfile();
  const t = useTranslations("stats");
  const [request, setRequest] = useState<Request>(() => {
    const month = todayOf(profile).toPlainYearMonth();
    return { month, promise: monthStats(profile, month) };
  });
  const [refreshing, startTransition] = useTransition();
  const open = (month: Temporal.PlainYearMonth) => { startTransition(() => { setRequest({ month, promise: monthStats(profile, month) }); }); };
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
        <Stats request={request} refreshing={refreshing} onRefresh={() => { open(request.month); }} />
      </Suspense>
    </SafeAreaView>
  );
}

function Tile({ label, value, mono = true }: { label: string; value: string; mono?: boolean }) {
  return (
    <View className="flex-1 gap-1 rounded-2xl bg-surface p-4">
      <Text className={`${mono ? "font-mono" : "font-sans"} text-2xl font-medium text-text`}>{value}</Text>
      <Text className="font-sans text-xs text-muted">{label}</Text>
    </View>
  );
}

function Stats({ request, refreshing, onRefresh }: { request: Request; refreshing: boolean; onRefresh: () => void }) {
  const t = useTranslations("stats");
  const stats = use(request.promise);
  const items = stats.items.filter((i) => i.due > 0);
  return (
    <ScrollView className="flex-1" contentContainerClassName="gap-6 px-4 pb-8 pt-2" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
      {stats.due === 0 ? (
        <View className="gap-2 rounded-2xl bg-surface p-5">
          <Text className="font-sans text-lg font-semibold text-text">{t("noData")}</Text>
          <Text className="font-sans text-muted">{t("noDataBody")}</Text>
        </View>
      ) : (
        <>
          <View className="flex-row gap-3">
            <Tile label={t("completion")} value={pct(stats.completion)} />
            <Tile label={t("done")} value={`${String(stats.completed)}/${String(stats.due)}`} />
          </View>
          <Tile mono={false} label={t("bestDay")} value={stats.bestWeekday === null ? "—" : weekdayName(stats.bestWeekday, "long")} />
          <View className="gap-3">
            <SectionTitle>{t("byWeekday")}</SectionTitle>
            {stats.byWeekday.map((w) => (
              <View key={w.weekday} className="flex-row items-center gap-3">
                <Text className="font-sans w-24 text-sm text-muted">{weekdayName(w.weekday, "long")}</Text>
                <View className="flex-1">
                  <ProgressBar ratio={w.completion} label={`${weekdayName(w.weekday, "long")}: ${pct(w.completion)}`} />
                </View>
                <Text className="font-mono w-12 text-right text-sm text-muted">{w.due === 0 ? "—" : pct(w.completion)}</Text>
              </View>
            ))}
          </View>
          <View className="gap-2">
            <SectionTitle>{t("items")}</SectionTitle>
            {items.map((i) => (
              <View key={i.itemId} className="gap-2 rounded-2xl bg-surface p-4">
                <View className="flex-row items-center justify-between gap-2">
                  <Text className="font-sans flex-1 text-base text-text">{i.title}</Text>
                  <Text className="font-mono text-sm text-muted">{pct(i.completion)}</Text>
                </View>
                <ProgressBar ratio={i.completion} label={`${i.title}: ${pct(i.completion)}`} />
                {i.kind === "habit" ? (
                  <Text className="font-sans text-sm text-faint">
                    {t("streak")}: {t("days", { count: i.streak.current })} · {t("best")}: {t("days", { count: i.streak.best })}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}
