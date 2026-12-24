import { describe, expect, it } from "vitest";
import { DEFAULT_GOAL_ICON, GOAL_ICONS, isGoalIcon, suggestIcon } from "./goal-icons";

describe("goal icons", () => {
  it("has no duplicates", () => {
    expect(new Set(GOAL_ICONS).size).toBe(GOAL_ICONS.length);
  });

  it.each([
    ["Correr mi primera 10K", "footprints"],
    ["Run a marathon", "footprints"],
    ["Ir al gimnasio 3 veces por semana", "dumbbell"],
    ["Inglés fluido para el laburo", "languages"],
    ["Leer 24 libros", "book-open"],
    ["Read 24 books this year", "book-open"],
    ["Ahorrar para el viaje a Japón", "piggy-bank"],
    ["Viajar a Europa", "plane"],
    ["Aprender a tocar la guitarra", "guitar"],
    ["Meditar todos los días", "brain"],
    ["Recibirme de ingeniera", "graduation-cap"],
    ["Lanzar mi startup", "rocket"],
  ])("%s → %s", (title, icon) => {
    expect(suggestIcon(title)).toBe(icon);
  });

  it.each([
    ["Contestar el correo", DEFAULT_GOAL_ICON],
    ["Corregir mi postura", DEFAULT_GOAL_ICON],
    ["Abrir un restaurante", DEFAULT_GOAL_ICON],
    ["Go to the theater", DEFAULT_GOAL_ICON],
    ["Terminar el catálogo", DEFAULT_GOAL_ICON],
    ["Get ready for summer", DEFAULT_GOAL_ICON],
    ["Conseguir trabajo", "briefcase"],
    ["Ahorrar 1000 pesos", "piggy-bank"],
    ["Bajar de peso", "heart-pulse"],
    ["¡Comer mejor!", "apple"],
    ["Adopt a cat", "dog"],
  ])("matches words, not letters inside them: %s → %s", (title, icon) => {
    expect(suggestIcon(title)).toBe(icon);
  });

  it("falls back to the default", () => {
    expect(suggestIcon("")).toBe(DEFAULT_GOAL_ICON);
    expect(suggestIcon("Algo raro")).toBe(DEFAULT_GOAL_ICON);
  });

  it("validates names", () => {
    expect(isGoalIcon("plane")).toBe(true);
    expect(isGoalIcon("skull")).toBe(false);
  });
});
