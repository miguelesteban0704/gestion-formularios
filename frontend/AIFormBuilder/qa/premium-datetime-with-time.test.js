import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

/* La hora en el selector de fecha viene activa por defecto (`withTime = true`
   en el picker; pestañas Fecha | Hora, emisión "YYYY-MM-DDTHH:mm") y se apaga
   solo con `withTime={false}` explícito. Un valor antiguo solo-fecha se sigue
   leyendo igual en ambos modos. */
test("premiumDatePickerExponeWithTimeActivoPorDefectoConEmisionDatetimeLocal", () => {
  const picker = read("src/components/ui/PremiumDatePicker.jsx");
  assert.match(picker, /withTime = true/, "withTime nace encendido: sin prop sí hay hora");
  assert.match(picker, /formatDateTimeISO\(d, t\)/, "con withTime emite YYYY-MM-DDTHH:mm");
  assert.match(picker, /formatDateISO\(d\)/, "sin withTime sigue emitiendo YYYY-MM-DD");
  assert.match(picker, /tabDate/, "la pestaña de fecha existe");
  assert.match(picker, /tabTime/, "la pestaña de hora existe");
  assert.match(picker, /parseValue/, "lee el valor entrante con o sin hora");
});

test("premiumDateFieldReenviaWithTimeYTipoDatetimeSinTocarDateNiTime", () => {
  const wrapper = read("src/components/ui/PremiumDateTime.jsx");
  assert.match(wrapper, /withTime = true/, "el wrapper acepta withTime (encendido por defecto, como el picker)");
  assert.doesNotMatch(wrapper, /withTime = false/, "el wrapper ya no apaga la hora por defecto");
  assert.match(wrapper, /withTime=\{showTime\}/, "el wrapper reenvía withTime al picker");
  assert.match(wrapper, /type === "datetime"/, "type=\"datetime\" activa la hora");
  assert.match(wrapper, /isTime \?/, "type=\"time\" sigue yendo al selector de hora");
});

test("confirmarSeHabilitaConFechaElegidaYLosDiasVecinosNoSonClicMuerto", () => {
  const picker = read("src/components/ui/PremiumDatePicker.jsx");
  // Confirmar exige fecha elegida y (con hora) una hora válida ya en curso.
  assert.match(picker, /canConfirm/, "el botón Confirmar se gobierna por canConfirm");
  assert.match(picker, /disabled=\{!canConfirm\}/, "Confirmar arranca deshabilitado y se habilita al elegir");
  // Los días del mes vecino se ven en la rejilla: clicarlos elige y navega a su mes.
  assert.doesNotMatch(picker, /disabled=\{!currentMonth\}/, "los días vecinos ya no son botones muertos");
  assert.match(picker, /pickDay/, "pickDay concentra la elección del día");
  // La sincronización con el valor del padre no corre con el diálogo abierto:
  // elegir fecha/hora en curso nunca se borra por un re-render del padre.
  assert.match(picker, /if \(open\) return;/, "la sincronización de la fecha no pisa la elección en curso");
  assert.match(picker, /!open && pH != null/, "la sincronización de la hora tampoco pisa la elección en curso");
});

test("formLifecycleUsaPremiumDatePickerWithTimeYDejaElDatetimeLocalNativo", () => {
  const lifecycle = read("src/components/forms/FormLifecycleSettings.tsx");
  assert.match(lifecycle, /<PremiumDatePicker\s+withTime/, "la caducidad se edita con withTime");
  assert.match(lifecycle, /language="es"/, "el idioma del snippet es el activo del componente");
  assert.doesNotMatch(lifecycle, /datetime-local/, "fuera el input nativo datetime-local");
  assert.match(lifecycle, /expiresAt/, "el valor sigue viajando en expiresAt");
});

test("elCampoDateDeFieldRendererMuestraLaHoraSinApagarla", () => {
  const renderer = read("src/components/public/FieldRenderer.jsx");
  const dateCase = renderer.slice(renderer.indexOf('field.type === "date"'));
  const dateBlock = dateCase.slice(0, dateCase.indexOf('field.type === "time"'));
  assert.match(dateBlock, /type="date"/, "el campo date conserva su tipo");
  assert.doesNotMatch(dateBlock, /withTime=\{false\}/, "el campo date no apaga la hora: la hereda activa del wrapper");
});

test("conWithTimeElTriggerMuestraLaHoraYSinElNoApareceNiElTitulo", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });

  try {
    const [{ PremiumDatePicker }, { PremiumDateField }] = await Promise.all([
      vite.ssrLoadModule("/src/components/ui/PremiumDatePicker.jsx"),
      vite.ssrLoadModule("/src/components/ui/PremiumDateTime.jsx"),
    ]);

    const conHora = renderToStaticMarkup(
      React.createElement(PremiumDatePicker, {
        withTime: true,
        value: "2026-12-14T15:30",
        onChange: () => {},
        language: "es",
      }),
    );
    assert.ok(
      conHora.includes("Seleccionar fecha y hora"),
      "el título del trigger anuncia fecha y hora",
    );
    assert.ok(conHora.includes("15:30"), "la pastilla del trigger muestra la hora (24 h en es)");

    const sinHora = renderToStaticMarkup(
      React.createElement(PremiumDatePicker, {
        withTime: false,
        value: "2026-12-14",
        onChange: () => {},
        language: "es",
      }),
    );
    assert.ok(!sinHora.includes("Seleccionar fecha y hora"), "con withTime={false} el título es solo de fecha");
    assert.ok(!sinHora.includes("pdp-chip"), "con withTime={false} no hay pastilla de hora");

    // Activo por defecto: sin prop, un valor con hora se anuncia y se enseña.
    const porDefecto = renderToStaticMarkup(
      React.createElement(PremiumDatePicker, {
        value: "2026-12-14T15:30",
        onChange: () => {},
        language: "es",
      }),
    );
    assert.ok(porDefecto.includes("Seleccionar fecha y hora"), "sin prop la hora viene activa por defecto");
    assert.ok(porDefecto.includes("15:30"), "sin prop la pastilla muestra la hora");

    // El camino real del campo de fecha (FieldRenderer → PremiumDateField):
    // sin prop debe verse la hora, y solo desaparece apagándola a propósito.
    const campoFecha = renderToStaticMarkup(
      React.createElement(PremiumDateField, {
        type: "date",
        value: "2026-12-14T15:30",
        onChange: () => {},
        language: "es",
      }),
    );
    assert.ok(campoFecha.includes("Seleccionar fecha y hora"), "el campo de fecha anuncia fecha y hora");
    assert.ok(campoFecha.includes("15:30"), "el campo de fecha muestra la hora en su pastilla");

    const campoFechaSinHora = renderToStaticMarkup(
      React.createElement(PremiumDateField, {
        type: "date",
        withTime: false,
        value: "2026-12-14",
        onChange: () => {},
        language: "es",
      }),
    );
    assert.ok(!campoFechaSinHora.includes("Seleccionar fecha y hora"), "withTime={false} en el campo apaga la hora");
    assert.ok(!campoFechaSinHora.includes("pdp-chip"), "con la hora apagada el campo no muestra pastilla");
  } finally {
    await vite.close();
  }
});
