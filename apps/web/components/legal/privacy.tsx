const CONTACT = "pyrux@pyrux.com.ar";
const UPDATED = "2026-12-07";

export function PrivacyEs() {
  return (
    <>
      <h1>Política de privacidad</h1>
      <p className="text-sm text-faint">Última actualización: {UPDATED}</p>
      <h2>Quién es responsable</h2>
      <p>
        Goal Planner es un servicio de Pyrux (Rosario, Argentina), responsable de la base de datos en los términos de la Ley
        25.326 de Protección de Datos Personales. Contacto: <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
      </p>
      <h2>Qué datos guardamos</h2>
      <ul>
        <li>Cuenta: email, contraseña (cifrada, nunca la vemos) o el identificador de Google/Apple si entrás con ellos.</li>
        <li>Perfil: usuario, nombre, foto, zona horaria, idioma y preferencias.</li>
        <li>Lo que cargás: goals, tareas, hábitos, eventos, registros y valores (por ejemplo, tu peso).</li>
        <li>
          Datos técnicos: registros de errores (Sentry), un historial de cambios para poder deshacer acciones y, si activás los
          recordatorios, el identificador de notificaciones de tu navegador o teléfono.
        </li>
      </ul>
      <h2>Para qué los usamos</h2>
      <p>
        Solo para que el servicio funcione: mostrarte tu calendario y estadísticas, mandarte recordatorios que actives y, si lo
        elegís, compartir ítems con tus amigos. No vendemos datos, no mostramos publicidad y no usamos cookies de analítica ni de
        seguimiento.
      </p>
      <h2>Cookies</h2>
      <p>Usamos solo cookies necesarias: la de sesión, la de idioma y la preferencia de tema.</p>
      <h2>Con quién se comparten</h2>
      <p>
        Con los proveedores que alojan el servicio, que los procesan por cuenta nuestra: Supabase (base de datos y autenticación,
        servidores en São Paulo, Brasil), Vercel (hosting), Sentry (errores), Resend (mails de acceso) y, en la app, Expo y Google
        (entrega de notificaciones). Lo que marques como compartido lo ven solo las personas que elijas.
      </p>
      <h2>Cuánto tiempo</h2>
      <p>
        Mientras tengas la cuenta. El historial de cambios se borra a los 90 días. Si borrás la cuenta desde Ajustes, se eliminan
        tus datos y tu foto en el momento; las copias de seguridad del proveedor rotan solas.
      </p>
      <h2>Tus derechos</h2>
      <p>
        Podés acceder, rectificar, exportar (Ajustes → Tus datos) y suprimir tus datos en cualquier momento, gratis. También podés
        escribirnos. La Agencia de Acceso a la Información Pública (AAIP), órgano de control de la Ley 25.326, atiende denuncias
        por incumplimientos.
      </p>
      <h2>Menores</h2>
      <p>El servicio está pensado para mayores de 13 años.</p>
      <h2>Cambios</h2>
      <p>Si cambiamos esta política te lo avisamos en la app antes de que rija.</p>
    </>
  );
}

export function PrivacyEn() {
  return (
    <>
      <h1>Privacy policy</h1>
      <p className="text-sm text-faint">Last updated: {UPDATED}</p>
      <h2>Who is responsible</h2>
      <p>
        Goal Planner is a service by Pyrux (Rosario, Argentina), the data controller under Argentine Personal Data Protection Law
        25.326. Contact: <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
      </p>
      <h2>What we store</h2>
      <ul>
        <li>Account: email, password (hashed, we never see it) or your Google/Apple identifier if you sign in with them.</li>
        <li>Profile: username, name, photo, time zone, language and preferences.</li>
        <li>What you add: goals, tasks, habits, events, entries and values (for example, your weight).</li>
        <li>
          Technical data: error logs (Sentry), a change history so actions can be undone and, if you turn reminders on, the
          notification identifier of your browser or phone.
        </li>
      </ul>
      <h2>Why</h2>
      <p>
        Only to run the service: show your calendar and stats, send the reminders you turn on and, if you choose, share items with
        friends. We don&apos;t sell data, show ads or use analytics or tracking cookies.
      </p>
      <h2>Cookies</h2>
      <p>Only necessary cookies: session, language and theme preference.</p>
      <h2>Who else processes it</h2>
      <p>
        The providers that host the service, on our behalf: Supabase (database and authentication, servers in São Paulo, Brazil),
        Vercel (hosting), Sentry (errors), Resend (sign-in emails) and, in the app, Expo and Google (notification delivery). What
        you mark as shared is visible only to the people you choose.
      </p>
      <h2>How long</h2>
      <p>
        As long as you keep the account. The change history is deleted after 90 days. Deleting your account in Settings removes
        your data and photo immediately; provider backups rotate on their own.
      </p>
      <h2>Your rights</h2>
      <p>
        You can access, correct, export (Settings → Your data) and delete your data at any time, for free, or write to us. The
        Argentine Agency for Access to Public Information (AAIP) handles complaints under Law 25.326.
      </p>
      <h2>Children</h2>
      <p>The service is meant for people over 13.</p>
      <h2>Changes</h2>
      <p>If this policy changes we&apos;ll tell you in the app before it applies.</p>
    </>
  );
}
