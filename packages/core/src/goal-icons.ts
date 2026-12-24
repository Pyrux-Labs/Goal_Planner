/**
 * Curated goal icons (lucide names). The same list is a CHECK constraint on
 * goals.icon (supabase/migrations/20261208120000_redesign.sql): change both.
 */
export const GOAL_ICON_GROUPS = {
  health: ["heart-pulse", "dumbbell", "bike", "footprints", "apple", "droplet", "moon", "brain"],
  learning: ["book-open", "graduation-cap", "languages", "pen-line", "lightbulb"],
  career: ["briefcase", "laptop", "code", "rocket", "presentation"],
  money: ["piggy-bank", "wallet", "trending-up", "coins"],
  creative: ["palette", "music", "camera", "guitar", "pen-tool"],
  people: ["users", "heart", "baby", "dog", "hand-heart"],
  home: ["house", "sprout", "utensils", "coffee", "sun"],
  travel: ["plane", "mountain", "map"],
  general: ["target", "trophy", "star", "flame", "sparkles"],
} as const;

export type GoalIconGroup = keyof typeof GOAL_ICON_GROUPS;
export type GoalIcon = (typeof GOAL_ICON_GROUPS)[GoalIconGroup][number];

export const GOAL_ICONS = Object.values(GOAL_ICON_GROUPS).flat() as [GoalIcon, ...GoalIcon[]];

export const DEFAULT_GOAL_ICON: GoalIcon = "target";

export const isGoalIcon = (value: string): value is GoalIcon => (GOAL_ICONS as readonly string[]).includes(value);

// Accent-free, lowercase → icon. Checked in order: the first hit wins. A stem matches the start of a word
// ("ahorr" → "ahorrar"); with a trailing space it must be the whole word ("cat " never matches "catalog").
const KEYWORDS: readonly (readonly [GoalIcon, readonly string[]])[] = [
  ["footprints", ["correr", "corriendo", "corrida", "corredor", "corro ", "maraton", "10k", "21k", "5k", "run ", "runs ", "runn", "jog", "camin", "walk", "trot"]],
  ["bike", ["bici", "ciclis", "bike", "cycl", "pedal"]],
  ["dumbbell", ["gym", "gimnas", "pesas", "muscul", "fuerza", "entren", "workout", "lift", "strength", "crossfit"]],
  ["droplet", ["agua ", "water ", "hidrat", "nadar", "swim", "natacion"]],
  ["apple", ["comer ", "comida sana", "dieta", "nutri", "verdura", "fruta", "eat ", "eating ", "diet", "vegan", "healthy food"]],
  ["moon", ["dorm", "sueno", "sleep", "descans", "rest ", "resting "]],
  ["brain", ["medit", "mindful", "terapia", "therap", "ansiedad", "anxiety", "mental", "yoga"]],
  ["heart-pulse", ["salud", "health", "cardio", "peso ", "weight", "fit ", "fitness"]],
  ["languages", ["ingles", "english", "frances", "french", "aleman", "german", "italiano", "italian", "portugues", "japones", "japanese", "idioma", "language", "duolingo", "chino", "chinese"]],
  ["graduation-cap", ["facu", "univers", "carrera de", "titul", "recib", "degree", "college", "master", "examen", "exam", "materia", "estudi", "study"]],
  ["book-open", ["leer", "libro", "lectura", "read ", "reading ", "book"]],
  ["pen-line", ["escrib", "write", "blog", "diario", "journal", "novela", "novel"]],
  ["code", ["program", "codigo", "code", "coding", "develop", "react ", "python", "javascript"]],
  ["rocket", ["emprend", "startup", "lanzar", "launch", "negocio", "business", "proyecto", "side project"]],
  ["briefcase", ["trabajo", "laburo", "empleo", "job", "career", "ascenso", "promot", "cliente", "client", "postul"]],
  ["presentation", ["charla", "talk", "presentac", "presentar ", "presentation", "hablar en publico", "public speaking"]],
  ["piggy-bank", ["ahorr", "save ", "saving", "fondo de emergencia", "emergency fund"]],
  ["plane", ["viaj", "travel", "trip ", "trips ", "vacacion", "vacation", "japon", "japan", "europa", "europe"]],
  ["mountain", ["montan", "mountain", "trekk", "hike", "escal", "climb"]],
  ["trending-up", ["invert", "invest", "acciones ", "stock", "crypto", "cripto"]],
  ["wallet", ["deuda", "debt", "gasto", "spend", "presupuesto", "budget", "plata ", "money", "dinero"]],
  ["guitar", ["guitarra", "guitar", "bajo ", "bass"]],
  ["music", ["musica", "music", "piano", "cantar", "sing ", "singing ", "bateria", "drum", "violin"]],
  ["camera", ["foto", "photo", "video", "youtube", "film"]],
  ["palette", ["dibuj", "draw", "pint", "paint", "arte ", "art ", "artist", "diseno", "design", "ilustr"]],
  ["baby", ["bebe", "baby", "hijo", "hija", "kids", "padre", "madre", "parent"]],
  ["dog", ["perro", "dog", "gato", "cat ", "cats ", "mascota", "pet ", "pets "]],
  ["users", ["amig", "friend", "famil", "social", "comunidad", "community"]],
  ["hand-heart", ["volunt", "donar", "donat", "ayudar", "charity"]],
  ["heart", ["pareja", "partner", "relacion", "relationship", "novia", "novio", "date ", "dates "]],
  ["house", ["casa ", "depto", "departamento", "home ", "house", "mudar", "move ", "moving ", "orden ", "ordenar ", "declutter"]],
  ["sprout", ["planta", "plant", "huerta", "garden", "jardin"]],
  ["utensils", ["cocin", "cook", "receta", "recipe"]],
  ["coffee", ["cafe", "coffee", "madrug", "morning routine", "rutina"]],
];

const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

/** Best icon for a goal title (es/en), or the default when nothing matches. */
export function suggestIcon(title: string): GoalIcon {
  // " word word ": the spaces mark where each word starts and ends.
  const text = ` ${normalize(title).replace(/[^a-z0-9]+/g, " ").trim()} `;
  for (const [icon, stems] of KEYWORDS) {
    if (stems.some((stem) => text.includes(` ${stem}`))) return icon;
  }
  return DEFAULT_GOAL_ICON;
}
