import { getCalendars, getLocales } from "expo-localization";
// One catalog for web and native: the app reads the web's messages directly.
import en from "../../web/messages/en.json";
import es from "../../web/messages/es.json";

export type Locale = "es" | "en";

const deviceLanguage = getLocales()[0].languageCode;

/** Same rule as the web: Spanish by default, English when the device asks for it. */
export const locale: Locale = deviceLanguage === "en" ? "en" : "es";

export const messages = locale === "en" ? en : es;

/** The device zone, used for signup (the profile zone wins once signed in). */
export const deviceTimeZone = getCalendars()[0].timeZone ?? "America/Argentina/Buenos_Aires";
