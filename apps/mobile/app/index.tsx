import { Redirect } from "expo-router";
import { Suspense, use, useState, useSyncExternalStore } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getSession, subscribeSession, supabase } from "@/lib/supabase";
import { colors } from "@/lib/theme";
import { loadToday } from "@/lib/today";

export default function TodayScreen() {
  const session = useSyncExternalStore(subscribeSession, getSession);
  if (session === undefined) return <Loading />;
  if (session === null) return <Redirect href="/login" />;
  return <Today />;
}

function Today() {
  // A new promise per refresh; `use` suspends on it (no effects for fetching).
  const [request, setRequest] = useState(loadToday);
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.brand}>Goal Planner</Text>
        <Pressable accessibilityRole="button" onPress={() => void supabase.auth.signOut()} hitSlop={12}>
          <Text style={styles.link}>Salir</Text>
        </Pressable>
      </View>
      <Suspense fallback={<Loading />}>
        <TodayList request={request} onRefresh={() => setRequest(loadToday())} />
      </Suspense>
    </SafeAreaView>
  );
}

interface TodayListProps {
  request: ReturnType<typeof loadToday>;
  onRefresh: () => void;
}

function TodayList({ request, onRefresh }: TodayListProps) {
  const { date, rows } = use(request);
  return (
    <FlatList
      data={rows}
      keyExtractor={(row) => row.key}
      refreshControl={<RefreshControl refreshing={false} onRefresh={onRefresh} tintColor={colors.muted} />}
      ListHeaderComponent={
        <Text accessibilityRole="header" style={styles.title}>
          {date}
        </Text>
      }
      ListEmptyComponent={<Text style={styles.muted}>Nada para hoy.</Text>}
      renderItem={({ item }) => (
        <View style={styles.row}>
          <Text style={styles.time}>{item.time ?? "Todo el día"}</Text>
          <Text style={styles.rowTitle}>{item.title}</Text>
        </View>
      )}
      contentContainerStyle={styles.list}
    />
  );
}

function Loading() {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={colors.accent} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, paddingTop: 8 },
  brand: { color: colors.gold, fontWeight: "600" },
  link: { color: colors.muted },
  title: { color: colors.text, fontSize: 28, fontWeight: "600", marginBottom: 16, textTransform: "capitalize" },
  list: { padding: 16, gap: 8 },
  muted: { color: colors.muted },
  row: { flexDirection: "row", gap: 12, padding: 14, borderRadius: 14, backgroundColor: colors.surface },
  time: { color: colors.muted, width: 84, fontVariant: ["tabular-nums"] },
  rowTitle: { color: colors.text, flex: 1, fontSize: 16 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg },
});
