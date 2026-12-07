/// <reference types="nativewind/types" />

// global.css is compiled by NativeWind (metro.config.js).
declare module "*.css";

// Font files resolve to an asset id (web-fonts.web.ts).
declare module "*.ttf" {
  const asset: number;
  export default asset;
}
