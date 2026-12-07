import { Suspense, use, useState, useTransition } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFormatter, useTranslations } from "use-intl";
import { Loading, ProgressBar } from "@/components/ui";
import { goalBg } from "@/lib/goal-colors";
import { loadGoals, type MobileGoalSummary } from "@/lib/goals";
import { useProfile } from "@/lib/profile-context";

export default function GoalsScreen() {
  const profile = useProfile();
  const t = useTranslations("goals");
  const [request, setRequest] = useState(() => loadGoals(profile));
  const [refreshing, startTransition] = useTransition();
  const refresh = () => { startTransition(() => { setRequest(loadGoals(profile)); }); };
  return (
    <SafeAreaView className="flex-1 bg-bg">
      <Text accessibilityRole="header" className="font-sans px-4 pb-2 pt-3 text-2xl font-semibold text-text">
        {t("title")}
      </Text>
      <Suspense fallback={<Loading />}>
        <GoalList request={request} refreshing={refreshing} onRefresh={refresh} />
      </Suspense>
    </SafeAreaView>
  );
}

function GoalList({ request, refreshing, onRefresh }: { request: Promise<MobileGoalSummary[]>; refreshing: boolean; onRefresh: () => void }) {
  const t = useTranslations("goals");
  const goals = use(request);
  return (
    <ScrollView className="flex-1" contentContainerClassName="gap-3 px-4 pb-8" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
      {goals.length === 0 ? (
        <View className="gap-2 rounded-2xl bg-surface p-5">
          <Text className="font-sans text-lg font-semibold text-text">{t("emptyTitle")}</Text>
          <Text className="font-sans text-muted">{t("emptyBody")}</Text>
        </View>
      ) : (
        goals.map((s) => <GoalCard key={s.goal.id} summary={s} />)
      )}
    </ScrollView>
  );
}

function GoalCard({ summary }: { summary: MobileGoalSummary }) {
  const t = useTranslations("goals");
  const format = useFormatter();
  const { goal, progress, unit, daysLeft, ended } = summary;
  const percent = Math.round(progress.ratio * 100);
  const detail =
    progress.kind === "metric"
      ? progress.current === null
        ? t("noData")
        : t("metricNow", { current: format.number(progress.current), unit: unit ?? "", target: format.number(goal.target_value ?? 0) })
      : progress.kind === "completion"
        ? t("completion", { done: progress.done, expected: progress.expected })
        : t("noData");
  return (
    <View className="gap-3 rounded-2xl bg-surface p-4">
      <View className="flex-row items-center gap-2">
        <View className={`size-2.5 rounded-full ${goalBg(goal.color)}`} />
        <Text className="font-sans flex-1 text-base font-semibold text-text">{goal.title}</Text>
        <Text className="font-mono text-sm text-muted">{t("progress", { percent })}</Text>
      </View>
      <ProgressBar ratio={progress.ratio} color={goalBg(goal.color)} label={`${goal.title}: ${t("progress", { percent })}`} />
      <View className="flex-row justify-between">
        <Text className="font-sans text-sm text-faint">{detail}</Text>
        <Text className="font-sans text-sm text-faint">{ended ? t("ended") : t("daysLeft", { count: daysLeft })}</Text>
      </View>
    </View>
  );
}
