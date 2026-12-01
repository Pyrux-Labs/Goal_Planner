import Link from "next/link";

const CONTACT = "pyrux@pyrux.com.ar";
const UPDATED = "2026-12-01";

export function TermsEs() {
  return (
    <>
      <h1>Términos y condiciones</h1>
      <p className="text-sm text-faint">Última actualización: {UPDATED}</p>
      <h2>El servicio</h2>
      <p>
        Goal Planner es un planificador de goals, tareas, hábitos y eventos ofrecido por Pyrux. Al crear una cuenta aceptás estos
        términos y la <Link href="/legal/privacy">política de privacidad</Link>.
      </p>
      <h2>Tu cuenta</h2>
      <ul>
        <li>Sos responsable de tu contraseña y de lo que se haga con tu cuenta.</li>
        <li>Lo que cargás es tuyo. Nos das permiso solo para guardarlo y mostrarlo según tus ajustes de privacidad.</li>
        <li>No uses el servicio para acosar a otros, cargar contenido ilegal ni intentar acceder a datos ajenos.</li>
      </ul>
      <h2>Conexiones de IA y API</h2>
      <p>
        Si conectás un asistente de IA o generás un token, ese tercero actúa en tu nombre con el nivel de acceso que elijas. Podés
        revocarlo y deshacer sus cambios desde Ajustes.
      </p>
      <h2>Funciones pagas</h2>
      <p>
        Algunas funciones (como las estadísticas anuales) pueden requerir un pago único. El precio se muestra antes de pagar y la
        compra queda atada a tu cuenta.
      </p>
      <h2>Disponibilidad</h2>
      <p>
        Hacemos lo posible para que funcione siempre y sin perder datos, pero el servicio se ofrece &quot;tal cual&quot;. Exportá
        tus datos cuando quieras desde Ajustes.
      </p>
      <h2>Baja</h2>
      <p>
        Podés borrar tu cuenta cuando quieras. Podemos suspender cuentas que incumplan estos términos, avisando antes salvo casos
        graves.
      </p>
      <h2>Ley aplicable</h2>
      <p>
        Rigen las leyes de la República Argentina. Consultas: <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
      </p>
    </>
  );
}

export function TermsEn() {
  return (
    <>
      <h1>Terms and conditions</h1>
      <p className="text-sm text-faint">Last updated: {UPDATED}</p>
      <h2>The service</h2>
      <p>
        Goal Planner is a planner for goals, tasks, habits and events offered by Pyrux. By creating an account you accept these
        terms and the <Link href="/legal/privacy">privacy policy</Link>.
      </p>
      <h2>Your account</h2>
      <ul>
        <li>You are responsible for your password and for what happens with your account.</li>
        <li>What you add is yours. You only allow us to store it and show it according to your privacy settings.</li>
        <li>Don&apos;t use the service to harass others, upload illegal content or try to access other people&apos;s data.</li>
      </ul>
      <h2>AI connections and API</h2>
      <p>
        If you connect an AI assistant or create a token, that third party acts on your behalf with the access level you choose.
        You can revoke it and undo its changes from Settings.
      </p>
      <h2>Paid features</h2>
      <p>
        Some features (like annual stats) may require a one-time payment. The price is shown before paying and the purchase is
        tied to your account.
      </p>
      <h2>Availability</h2>
      <p>
        We do our best to keep it running without losing data, but the service is provided &quot;as is&quot;. Export your data
        any time from Settings.
      </p>
      <h2>Leaving</h2>
      <p>
        You can delete your account whenever you want. We may suspend accounts that break these terms, with notice except in
        serious cases.
      </p>
      <h2>Governing law</h2>
      <p>
        The laws of Argentina apply. Questions: <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
      </p>
    </>
  );
}
