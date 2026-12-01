import { describe, expect, it } from "vitest";
import { parseDate } from "./dates";
import { parseQuickAdd, type QuickAddLocale } from "./quick-add";

// Tuesday, 1 December 2026.
const TODAY = parseDate("2026-12-01");

interface Expected {
  title?: string;
  kind?: "task" | "habit" | "event";
  date?: string;
  time?: string | null;
  duration?: number;
  rrule?: string | null;
}

type Case = [input: string, expected: Expected, locale?: QuickAddLocale];

const ES: Case[] = [
  // Gino's flows
  ["dentista el jueves a las 10", { title: "Dentista", kind: "event", date: "2026-12-03", time: "10:00", duration: 60 }],
  ["gym lun mie vie 19hs", { title: "Gym", kind: "habit", date: "2026-12-02", time: "19:00", rrule: "FREQ=WEEKLY;BYDAY=MO,WE,FR" }],
  ["inyección todos los lunes 9 veces", { title: "Inyección", kind: "task", date: "2026-12-07", time: null, rrule: "FREQ=WEEKLY;BYDAY=MO;COUNT=9" }],
  ["recital el 12/12 a las 21", { title: "Recital", kind: "event", date: "2026-12-12", time: "21:00" }],
  ["turno médico mañana 10:30", { title: "Turno médico", kind: "event", date: "2026-12-02", time: "10:30" }],
  ["pesarme todos los días", { title: "Pesarme", kind: "habit", rrule: "FREQ=DAILY", date: "2026-12-01", time: null }],
  // The landing page's examples (apps/web messages "landing"): keep them true.
  ["Dentista el jueves a las 10", { title: "Dentista", kind: "event", date: "2026-12-03", time: "10:00" }],
  ["Leer 20 minutos todos los días", { title: "Leer", kind: "habit", duration: 20, rrule: "FREQ=DAILY" }],
  ["Gym lunes, miércoles y viernes a las 7", { title: "Gym", kind: "habit", time: "07:00", rrule: "FREQ=WEEKLY;BYDAY=MO,WE,FR" }],
  // relative days
  ["comprar pan hoy", { title: "Comprar pan", kind: "task", date: "2026-12-01", time: null }],
  ["llamar a mamá mañana", { title: "Llamar a mamá", kind: "task", date: "2026-12-02" }],
  ["pagar luz pasado mañana", { title: "Pagar luz", date: "2026-12-03" }],
  ["renovar DNI en 3 días", { title: "Renovar DNI", date: "2026-12-04" }],
  ["entregar TP en 2 semanas", { title: "Entregar TP", date: "2026-12-15" }],
  ["planificar la semana que viene", { title: "Planificar", date: "2026-12-08" }],
  ["asado el sábado", { title: "Asado", date: "2026-12-05", rrule: null }],
  ["reunión el martes", { title: "Reunión", date: "2026-12-08" }],
  ["fútbol el viernes que viene", { title: "Fútbol", date: "2026-12-04" }],
  ["cumple de Juli el domingo a las 20", { title: "Cumple de Juli", date: "2026-12-06", time: "20:00", kind: "event" }],
  ["cine esta noche a las 22", { title: "Cine", date: "2026-12-01", time: "22:00" }],
  ["llamar al banco el próximo lunes", { title: "Llamar al banco", date: "2026-12-07" }],
  // calendar dates
  ["vacaciones 15/01", { title: "Vacaciones", date: "2027-01-15" }],
  ["reunión el 3 de enero", { title: "Reunión", date: "2027-01-03" }],
  ["cumple de papá 24 de diciembre", { title: "Cumple de papá", date: "2026-12-24" }],
  ["vencimiento monotributo 20/12", { title: "Vencimiento monotributo", date: "2026-12-20" }],
  ["navidad 25 de diciembre", { title: "Navidad", date: "2026-12-25" }],
  ["examen 10 de febrero a las 9", { title: "Examen", date: "2027-02-10", time: "09:00" }],
  // times
  ["clase 18:30", { title: "Clase", time: "18:30", kind: "event" }],
  ["reunión a las 9", { title: "Reunión", time: "09:00" }],
  ["almuerzo al mediodía", { title: "Almuerzo", time: "12:00" }],
  ["cena a las 9 de la noche", { title: "Cena", time: "21:00" }],
  ["correr a las 7 de la mañana", { title: "Correr", time: "07:00" }],
  ["siesta a las 3 de la tarde", { title: "Siesta", time: "15:00" }],
  ["call 10hs", { title: "Call", time: "10:00" }],
  ["call 10 hs", { title: "Call", time: "10:00" }],
  ["call 10h", { title: "Call", time: "10:00" }],
  ["daily 9.30", { title: "Daily", time: "09:30" }, "es"],
  ["partido de 20 a 22", { title: "Partido", time: "20:00", duration: 120 }],
  ["taller de 10:30 a 12", { title: "Taller", time: "10:30", duration: 90 }],
  ["guardia 8-14hs", { title: "Guardia", time: "08:00", duration: 360 }],
  ["reunión mañana a las 15 por 2 horas", { title: "Reunión", date: "2026-12-02", time: "15:00", duration: 120 }],
  ["call a las 11 durante 30 minutos", { title: "Call", time: "11:00", duration: 30 }],
  ["turno 16hs 45 min", { title: "Turno", time: "16:00", duration: 45 }],
  ["reunión por media hora a las 17", { title: "Reunión", time: "17:00", duration: 30 }],
  // recurrence
  ["tomar agua todos los días", { title: "Tomar agua", kind: "habit", rrule: "FREQ=DAILY" }],
  ["meditar cada día", { title: "Meditar", rrule: "FREQ=DAILY" }],
  ["leer diario", { title: "Leer", rrule: "FREQ=DAILY" }],
  ["regar plantas cada 3 días", { title: "Regar plantas", rrule: "FREQ=DAILY;INTERVAL=3" }],
  ["cortar el pelo cada 4 semanas", { title: "Cortar el pelo", rrule: "FREQ=WEEKLY;INTERVAL=4" }],
  ["pagar alquiler todos los meses", { title: "Pagar alquiler", rrule: "FREQ=MONTHLY" }],
  ["pagar alquiler el 10/12 todos los meses", { title: "Pagar alquiler", date: "2026-12-10", rrule: "FREQ=MONTHLY" }],
  ["control médico cada 6 meses", { title: "Control médico", rrule: "FREQ=MONTHLY;INTERVAL=6" }],
  ["revisión anual", { title: "Revisión", rrule: "FREQ=YEARLY" }],
  ["limpiar la casa todas las semanas", { title: "Limpiar la casa", rrule: "FREQ=WEEKLY" }],
  ["inglés lunes y miércoles a las 18", { title: "Inglés", rrule: "FREQ=WEEKLY;BYDAY=MO,WE", time: "18:00", date: "2026-12-02" }],
  ["natación martes, jueves y sábado", { title: "Natación", rrule: "FREQ=WEEKLY;BYDAY=TU,TH,SA", date: "2026-12-01" }],
  ["yoga los martes", { title: "Yoga", rrule: "FREQ=WEEKLY;BYDAY=TU", date: "2026-12-01" }],
  ["feria los sábados", { title: "Feria", rrule: "FREQ=WEEKLY;BYDAY=SA", date: "2026-12-05" }],
  ["misa los domingos 11hs", { title: "Misa", rrule: "FREQ=WEEKLY;BYDAY=SU", time: "11:00" }],
  ["trabajo de lunes a viernes 9 a 18", { title: "Trabajo", rrule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", time: "09:00", duration: 540 }],
  ["standup días de semana 9:15", { title: "Standup", rrule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", time: "09:15" }],
  ["caminar fines de semana", { title: "Caminar", rrule: "FREQ=WEEKLY;BYDAY=SA,SU", date: "2026-12-05" }],
  ["vitamina D todos los días 10 veces", { title: "Vitamina D", kind: "task", rrule: "FREQ=DAILY;COUNT=10" }],
  ["antibiótico 7 veces", { title: "Antibiótico", kind: "task", rrule: "FREQ=DAILY;COUNT=7" }],
  ["kinesio lun mie 3 veces", { title: "Kinesio", rrule: "FREQ=WEEKLY;BYDAY=MO,WE;COUNT=3" }],
  ["sesión cada 2 semanas cinco veces", { title: "Sesión", rrule: "FREQ=WEEKLY;INTERVAL=2;COUNT=5" }],
  ["gym lun, mié y vie a las 19", { title: "Gym", rrule: "FREQ=WEEKLY;BYDAY=MO,WE,FR", time: "19:00" }],
  ["GYM LUNES MIERCOLES VIERNES", { title: "GYM", rrule: "FREQ=WEEKLY;BYDAY=MO,WE,FR" }],
  // words that look like dates but are not
  ["mi cumple", { title: "Mi cumple", rrule: null, date: "2026-12-01", time: null }],
  ["ir al mar", { title: "Ir al mar", rrule: null }],
  ["comprar 2 kilos de pan", { title: "Comprar 2 kilos de pan", time: null }],
  ["leer 20 páginas todos los días", { title: "Leer 20 páginas", rrule: "FREQ=DAILY" }],
  ["", { title: "", kind: "task", date: "2026-12-01" }],
  ["   tarea con espacios   ", { title: "Tarea con espacios" }],
  ["ver a Domingo el sábado", { title: "Ver a Domingo", date: "2026-12-05" }],
  ["vie 9hs", { date: "2026-12-04", time: "09:00", rrule: null }],
];

const EN: Case[] = [
  // Landing examples (en).
  ["Dentist Thursday at 10", { title: "Dentist", kind: "event", date: "2026-12-03", time: "10:00" }, "en"],
  ["Read 20 minutes every day", { title: "Read", kind: "habit", duration: 20, rrule: "FREQ=DAILY" }, "en"],
  ["Gym Monday, Wednesday and Friday at 7", { title: "Gym", kind: "habit", time: "07:00", rrule: "FREQ=WEEKLY;BYDAY=MO,WE,FR" }, "en"],
  ["dentist on thursday at 10am", { title: "Dentist", kind: "event", date: "2026-12-03", time: "10:00" }],
  ["call mom tomorrow 6pm", { title: "Call mom", date: "2026-12-02", time: "18:00" }],
  ["gym mon wed fri 7pm", { title: "Gym", kind: "habit", rrule: "FREQ=WEEKLY;BYDAY=MO,WE,FR", time: "19:00" }],
  ["injection every monday 9 times", { title: "Injection", kind: "task", rrule: "FREQ=WEEKLY;BYDAY=MO;COUNT=9", date: "2026-12-07" }],
  ["buy milk today", { title: "Buy milk", date: "2026-12-01" }],
  ["pay rent the day after tomorrow", { title: "Pay rent", date: "2026-12-03" }],
  ["submit report in 3 days", { title: "Submit report", date: "2026-12-04" }],
  ["review in 2 weeks", { title: "Review", date: "2026-12-15" }],
  ["plan next week", { title: "Plan", date: "2026-12-08" }],
  ["bbq on saturday", { title: "Bbq", date: "2026-12-05" }],
  ["meeting next tuesday at 3pm", { title: "Meeting", date: "2026-12-08", time: "15:00" }],
  ["dinner tonight at 9pm", { title: "Dinner", date: "2026-12-01", time: "21:00" }],
  ["lunch at noon", { title: "Lunch", time: "12:00" }],
  ["run at 6:30am", { title: "Run", time: "06:30" }],
  ["class 18:30", { title: "Class", time: "18:30" }],
  ["call at 11 for 30 minutes", { title: "Call", time: "11:00", duration: 30 }],
  ["workshop from 10 to 12", { title: "Workshop", time: "10:00", duration: 120 }],
  ["shift 8-2pm", { title: "Shift", time: "08:00", duration: 360 }],
  ["meeting at 3pm for 2 hours", { title: "Meeting", time: "15:00", duration: 120 }],
  ["meeting at 3 in the afternoon", { title: "Meeting", time: "15:00" }],
  ["christmas dinner december 25", { title: "Christmas dinner", date: "2026-12-25" }],
  ["holiday 15 january", { title: "Holiday", date: "2027-01-15" }],
  ["exam on 10/02 at 9am", { title: "Exam", date: "2027-02-10", time: "09:00" }],
  ["drink water every day", { title: "Drink water", kind: "habit", rrule: "FREQ=DAILY" }],
  ["meditate daily", { title: "Meditate", rrule: "FREQ=DAILY" }],
  ["water plants every 3 days", { title: "Water plants", rrule: "FREQ=DAILY;INTERVAL=3" }],
  ["haircut every 4 weeks", { title: "Haircut", rrule: "FREQ=WEEKLY;INTERVAL=4" }],
  ["pay rent monthly", { title: "Pay rent", rrule: "FREQ=MONTHLY" }],
  ["checkup every 6 months", { title: "Checkup", rrule: "FREQ=MONTHLY;INTERVAL=6" }],
  ["review yearly", { title: "Review", rrule: "FREQ=YEARLY" }],
  ["clean weekly", { title: "Clean", rrule: "FREQ=WEEKLY" }],
  ["english monday and wednesday at 6pm", { title: "English", rrule: "FREQ=WEEKLY;BYDAY=MO,WE", time: "18:00" }],
  ["swim tue thu sat", { title: "Swim", rrule: "FREQ=WEEKLY;BYDAY=TU,TH,SA", date: "2026-12-01" }],
  ["yoga on tuesdays", { title: "Yoga", rrule: "FREQ=WEEKLY;BYDAY=TU" }],
  ["market saturdays", { title: "Market", rrule: "FREQ=WEEKLY;BYDAY=SA", date: "2026-12-05" }],
  ["church every sunday 11am", { title: "Church", rrule: "FREQ=WEEKLY;BYDAY=SU", time: "11:00" }],
  ["standup weekdays 9:15", { title: "Standup", rrule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", time: "09:15" }],
  ["work monday to friday 9 to 6pm", { title: "Work", rrule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", time: "09:00", duration: 540 }],
  ["hike weekends", { title: "Hike", rrule: "FREQ=WEEKLY;BYDAY=SA,SU" }],
  ["pills 7 times", { title: "Pills", kind: "task", rrule: "FREQ=DAILY;COUNT=7" }],
  ["physio mon wed three times", { title: "Physio", rrule: "FREQ=WEEKLY;BYDAY=MO,WE;COUNT=3" }],
  ["read 20 pages every day", { title: "Read 20 pages", rrule: "FREQ=DAILY" }],
  ["buy 2 kg of bread", { title: "Buy 2 kg of bread", time: null }],
  ["finish the deck", { title: "Finish the deck", kind: "task", date: "2026-12-01", time: null, rrule: null }],
];

function check([input, expected, locale]: Case, defaultLocale: QuickAddLocale) {
  const d = parseQuickAdd(input, { locale: locale ?? defaultLocale, today: TODAY });
  const actual: Expected = {
    title: d.title,
    kind: d.kind,
    date: d.date.toString(),
    time: d.time ? d.time.toString().slice(0, 5) : null,
    duration: d.durationMinutes,
    rrule: d.rrule,
  };
  const picked = Object.fromEntries(Object.keys(expected).map((k) => [k, actual[k as keyof Expected]]));
  expect(picked, input).toEqual(expected);
}

describe("parseQuickAdd (es)", () => {
  it.each(ES)("%s", (...c) => {
    check(c, "es");
  });
});

describe("parseQuickAdd (en)", () => {
  it.each(EN)("%s", (...c) => {
    check(c, "en");
  });
});

it("has a table of more than 100 phrases", () => {
  expect(ES.length + EN.length).toBeGreaterThan(100);
});
