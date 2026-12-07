/// <reference lib="dom" />
import JetBrainsMono400 from "@expo-google-fonts/jetbrains-mono/400Regular/JetBrainsMono_400Regular.ttf";
import JetBrainsMono500 from "@expo-google-fonts/jetbrains-mono/500Medium/JetBrainsMono_500Medium.ttf";
import Manrope400 from "@expo-google-fonts/manrope/400Regular/Manrope_400Regular.ttf";
import Manrope500 from "@expo-google-fonts/manrope/500Medium/Manrope_500Medium.ttf";
import Manrope600 from "@expo-google-fonts/manrope/600SemiBold/Manrope_600SemiBold.ttf";
import Manrope700 from "@expo-google-fonts/manrope/700Bold/Manrope_700Bold.ttf";
import { Asset } from "expo-asset";

// One family with several weights, like the native font XML: font-weight picks the face.
const faces: [number, string, number][] = [
  [Manrope400, "Manrope", 400],
  [Manrope500, "Manrope", 500],
  [Manrope600, "Manrope", 600],
  [Manrope700, "Manrope", 700],
  [JetBrainsMono400, "JetBrainsMono", 400],
  [JetBrainsMono500, "JetBrainsMono", 500],
];

const style = document.createElement("style");
style.textContent = faces
  .map(([asset, family, weight]) => `@font-face{font-family:"${family}";font-weight:${String(weight)};font-display:swap;src:url("${Asset.fromModule(asset).uri}") format("truetype");}`)
  .join("\n");
document.head.appendChild(style);

export {};
