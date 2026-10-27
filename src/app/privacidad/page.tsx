import type { Metadata } from "next";
import Link from "next/link";

import { Dato, DocumentoLegal } from "@/components/legal/documento";
import { PROVEEDORES, RESPONSABLE } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Política de tratamiento de datos personales",
  description: "Cómo Walaw recolecta, usa y protege los datos personales, conforme a la Ley 1581 de 2012.",
};

export default function PrivacidadPage() {
  return (
    <DocumentoLegal titulo="Política de tratamiento de datos personales">
      <p>
        Esta política explica cómo Walaw trata los datos personales de quienes usan la plataforma, en cumplimiento de la Ley 1581
        de 2012, el Decreto 1377 de 2013 (compilado en el Decreto 1074 de 2015) y las demás normas colombianas sobre protección de
        datos personales.
      </p>

      <h2>1. Responsable del tratamiento</h2>
      <ul>
        <li>
          Nombre o razón social: <Dato valor={RESPONSABLE.nombre} />
        </li>
        <li>
          Cédula o NIT: <Dato valor={RESPONSABLE.documento} />
        </li>
        <li>
          Domicilio y dirección: <Dato valor={RESPONSABLE.domicilio} />
        </li>
        <li>
          Correo para consultas y reclamos:{" "}
          {RESPONSABLE.correo ? <a href={`mailto:${RESPONSABLE.correo}`}>{RESPONSABLE.correo}</a> : <Dato valor={null} />}
        </li>
      </ul>

      <h2>2. Qué datos tratamos</h2>
      <ul>
        <li>
          <strong>Datos de las personas usuarias:</strong> nombre, correo electrónico, nombre del bufete, rol dentro del bufete,
          contraseña (guardada cifrada; nadie en Walaw puede leerla) y registros técnicos de uso, como la fecha de ingreso.
        </li>
        <li>
          <strong>Información de procesos judiciales:</strong> número de radicado y la información que la Rama Judicial publica en su
          consulta pública de procesos (despacho, partes, actuaciones y sus fechas). Walaw no accede a procesos con reserva legal ni a
          información que no esté publicada en esas consultas.
        </li>
        <li>
          <strong>Información que agrega el bufete:</strong> nombres internos de los procesos, responsables asignados y notas.
        </li>
      </ul>
      <p>Walaw no solicita datos sensibles ni datos de niñas, niños o adolescentes.</p>

      <h2>3. Para qué los usamos</h2>
      <ul>
        <li>Crear y administrar la cuenta del bufete y de cada persona usuaria.</li>
        <li>Consultar diariamente las fuentes judiciales públicas y detectar actuaciones nuevas.</li>
        <li>Enviar los avisos y correos del servicio (actuaciones nuevas, resúmenes, invitaciones, recuperación de contraseña).</li>
        <li>Atender solicitudes de soporte, demostraciones y facturación del servicio.</li>
        <li>Mantener la seguridad de la plataforma y cumplir obligaciones legales.</li>
      </ul>
      <p>Walaw no vende ni alquila datos personales y no los usa para publicidad de terceros.</p>

      <h2>4. Bufetes, clientes y datos de terceros</h2>
      <p>
        Cada bufete decide qué procesos vigila y es el responsable de los datos de sus propios clientes que registra en Walaw (por
        ejemplo, en nombres internos o notas). Frente a esa información, Walaw actúa como encargado del tratamiento: la guarda y la
        procesa solo para prestar el servicio al bufete, y cada bufete solo puede ver su propia información.
      </p>

      <h2>5. Proveedores y transferencia internacional</h2>
      <p>Para funcionar, Walaw usa proveedores tecnológicos que guardan o procesan datos por su cuenta, con servidores fuera de Colombia:</p>
      <ul>
        {PROVEEDORES.map((p) => (
          <li key={p.nombre}>
            {p.nombre}: {p.uso} ({p.pais}).
          </li>
        ))}
      </ul>
      <p>
        Al aceptar esta política, la persona titular autoriza esa transmisión internacional de sus datos, que se hace solo para
        prestar el servicio y con proveedores que aplican medidas de seguridad reconocidas.
      </p>

      <h2>6. Derechos de los titulares</h2>
      <p>Como titular de tus datos personales tienes derecho a:</p>
      <ul>
        <li>Conocer, actualizar y rectificar tus datos.</li>
        <li>Pedir prueba de la autorización que otorgaste.</li>
        <li>Ser informado sobre el uso que se ha dado a tus datos.</li>
        <li>
          Revocar la autorización o pedir que se eliminen tus datos, cuando no exista un deber legal o contractual de conservarlos.
        </li>
        <li>Acceder gratuitamente a tus datos.</li>
        <li>
          Presentar quejas ante la Superintendencia de Industria y Comercio, después de haber hecho la consulta o el reclamo ante
          Walaw.
        </li>
      </ul>
      <p>
        Puedes actualizar tu nombre y tus preferencias de correo en cualquier momento desde <strong>Ajustes</strong> dentro de la
        aplicación.
      </p>

      <h2>7. Cómo hacer consultas y reclamos</h2>
      <p>
        Escribe al correo para consultas y reclamos indicado en el numeral 1, con tu nombre, tu correo registrado, la descripción
        de lo que pides y los documentos que quieras hacer valer.
      </p>
      <ul>
        <li>
          <strong>Consultas:</strong> se responden en un máximo de diez (10) días hábiles. Si no es posible en ese plazo, te
          informaremos el motivo y la nueva fecha, que no superará cinco (5) días hábiles adicionales.
        </li>
        <li>
          <strong>Reclamos</strong> (corrección, actualización, supresión o incumplimiento): se responden en un máximo de quince (15)
          días hábiles, prorrogables hasta por ocho (8) días hábiles más, avisándote el motivo. Si el reclamo está incompleto, te lo
          diremos dentro de los cinco (5) días siguientes; si pasados dos (2) meses no lo completas, se entenderá que desististe.
        </li>
      </ul>

      <h2>8. Seguridad y conservación</h2>
      <p>
        Walaw usa conexiones cifradas, contraseñas cifradas y controles de acceso en la base de datos para que cada bufete vea solo
        su información. Los datos se conservan mientras la cuenta esté activa y durante el tiempo necesario para cumplir las
        finalidades descritas y las obligaciones legales. El administrador del bufete puede eliminar la cuenta del bufete con
        todos sus datos en cualquier momento desde <strong>Ajustes</strong>; también puedes pedirlo al correo de contacto.
      </p>

      <h2>9. Cambios a esta política</h2>
      <p>
        Si esta política cambia de forma importante, lo informaremos por correo o dentro de la aplicación antes de aplicar el
        cambio. La fecha de la versión vigente aparece al inicio de esta página.
      </p>

      <p className="text-sm text-muted-foreground">
        Consulta también los <Link href="/terminos">términos de uso</Link>.
      </p>
    </DocumentoLegal>
  );
}
