import "../global.css";
import "@/lib/web-fonts";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { IntlProvider } from "use-intl";
import { deviceTimeZone, locale, messages } from "@/lib/i18n";

export default function RootLayout() {
  return (
    <IntlProvider locale={locale} messages={messages} timeZone={deviceTimeZone}>
      <SafeAreaProvider>
        <StatusBar style="auto" />
        <Stack screenOptions={{ headerShown: false }} />
      </SafeAreaProvider>
    </IntlProvider>
  );
}
