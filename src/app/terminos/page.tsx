import type { Metadata } from "next";
import Link from "next/link";

import { Dato, DocumentoLegal } from "@/components/legal/documento";
import { RESPONSABLE } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Términos de uso",
  description: "Condiciones de uso de Walaw, la plataforma de vigilancia de procesos judiciales.",
};

export default function TerminosPage() {
  return (
    <DocumentoLegal titulo="Términos de uso">
      <p>
        Estos términos regulan el uso de Walaw, plataforma operada por <Dato valor={RESPONSABLE.nombre} />. Al crear una cuenta o usar
        Walaw aceptas estos términos y la <Link href="/privacidad">política de tratamiento de datos personales</Link>.
      </p>

      <h2>1. Qué es Walaw</h2>
      <p>
        Walaw consulta a diario las fuentes públicas de la Rama Judicial con los radicados que registra el bufete, detecta las
        actuaciones nuevas y las avisa por la aplicación y por correo.
      </p>

      <h2>2. Lo que Walaw no es</h2>
      <ul>
        <li>
          Walaw <strong>no presta asesoría jurídica</strong> ni reemplaza la revisión del expediente, de los estados, de los
          traslados o de las notificaciones del despacho.
        </li>
        <li>
          Los <strong>términos procesales se cuentan según la ley y lo que publique el despacho</strong>, no según la fecha en que
          Walaw detecta o avisa una actuación.
        </li>
        <li>
          Walaw <strong>depende de fuentes públicas que no controla</strong>. Esas fuentes pueden estar caídas, demorar la
          publicación, cambiar su formato o contener errores. Cuando una consulta falla, Walaw lo informa como “no consultado” y
          reintenta; nunca completa información por su cuenta.
        </li>
      </ul>

      <h2>3. Cuentas y equipo</h2>
      <ul>
        <li>Quien crea la cuenta del bufete queda como administrador y puede invitar o retirar a otras personas.</li>
        <li>Cada persona es responsable de mantener su contraseña en secreto y de la actividad hecha con su cuenta.</li>
        <li>El bufete debe registrar solo procesos sobre los que tenga un interés legítimo y usar Walaw conforme a la ley.</li>
      </ul>

      <h2>4. Prueba gratuita, planes y pagos</h2>
      <ul>
        <li>Cada bufete nuevo tiene 15 días de prueba gratuita, sin tarjeta de crédito.</li>
        <li>
          Al terminar la prueba, para seguir con la vigilancia diaria se debe contratar uno de los{" "}
          <Link href="/planes">planes</Link>. Los precios publicados pueden cambiar; los cambios no afectan periodos ya pagados.
        </li>
        <li>
          Si la prueba o la suscripción vencen, Walaw deja de consultar los procesos y de enviar avisos, y lo indica claramente en
          la aplicación. La información guardada se puede seguir viendo y descargando.
        </li>
      </ul>

      <h2>5. Información del bufete</h2>
      <p>
        La información que el bufete registra es suya. Puede descargarla en Excel desde la sección de reportes. El administrador
        puede eliminar la cuenta del bufete con todos sus datos desde Ajustes, o pedirlo escribiendo a{" "}
        {RESPONSABLE.correo ? <a href={`mailto:${RESPONSABLE.correo}`}>{RESPONSABLE.correo}</a> : <Dato valor={null} />}.
      </p>

      <h2>6. Disponibilidad</h2>
      <p>
        Hacemos lo razonable para que Walaw funcione todos los días y avise antes de las 8:00 a. m. (hora de Colombia), pero no
        podemos garantizar un servicio sin interrupciones, en especial cuando fallan las fuentes judiciales o los proveedores de
        tecnología.
      </p>

      <h2>7. Responsabilidad</h2>
      <p>
        En la medida en que la ley lo permita, Walaw no responde por decisiones tomadas solo con base en sus avisos, ni por
        perjuicios causados por fallas, demoras o errores de las fuentes judiciales públicas. Nada de lo anterior limita los
        derechos que la ley colombiana reconoce de forma irrenunciable.
      </p>

      <h2>8. Cambios y ley aplicable</h2>
      <p>
        Si estos términos cambian de forma importante lo avisaremos por correo o dentro de la aplicación antes de que el cambio
        aplique. Estos términos se rigen por las leyes de la República de Colombia.
      </p>
    </DocumentoLegal>
  );
}
