import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Check,
  CircleCheck,
  CircleAlert,
  SlidersHorizontal,
  Ruler,
  Mail,
  AtSign,
  Hash,
  Phone as PhoneIcon,
  ShieldCheck,
  Globe,
} from "lucide-react";
import { Input, Label } from "../ui/Input.jsx";
import { FieldRenderer } from "../public/FieldRenderer.jsx";

import { cn } from "../../lib/utils.js";
import { validateField, getFieldLabel, getCustomValidationMessage, formatValidationMessage } from "../../lib/validate.js";
import { GENDER_OPTIONS, getSpecialFieldType, isStatic } from "../../lib/fieldTypes.js";
import { PHONE_COUNTRIES, buildPhonePattern, digitsFor, digitsLabel, ANY_PHONE_PATTERN, countryLabel } from "../../lib/phoneRules.js";
import { PhoneFlag } from "../ui/PhoneFlag.jsx";
import { CountrySelect, CountryOption } from "../ui/CountrySelect.jsx";

/*
 * Editor premium de la validación de un campo.
 *
 * Antes eran filas sueltas de inputs (min/max, regex, mensaje) siempre visibles,
 * sin agrupar ni explicar: el usuario veía doce cajas sin saber cuáles le
 * afectaban. Aquí cada regla se gobierna con un interruptor, se agrupa por
 * categoría (Obligatorio · Formato · Longitud y límites) y se prueba en vivo,
 * para que el ajuste sea de un vistazo y de un clic.
 *
 * El contrato de datos NO cambia: se sigue escribiendo el mismo objeto
 * `field.validation = { minLength, maxLength, min, max, pattern, message }` y
 * `field.required`, así que el autosave, la persistencia y `validate.js`
 * siguen intactos. Apagar una regla la deja en `null` en vez de borrar la clave,
 * para que el autosave registre el cambio.
 */

const LENGTH_TYPES = ["short_text", "long_text", "password", "address", "phone"];

/*
 * Máximo con el que nace la regla de longitud al activarla sin valores previos.
 * Sin esto, el interruptor no se encendería: `lengthOn` se deriva de que exista
 * un `minLength`/`maxLength`, y sembrar `null` dejaría la regla apagada. Es solo
 * un punto de partida que el autor ajusta (o vacía) a su gusto.
 */
const LENGTH_DEFAULT_MAX = {
  short_text: 100,
  long_text: 500,
  address: 200,
  password: 64,
  phone: 20,
};

const emptyToNull = (value) => (value === "" ? null : value);
const parseNumber = (value) => (value === "" ? null : Number(value));

/** ¿La regla está activa? Un valor distinto de `null`/`undefined` lo está. */
const isOn = (value) => value !== null && value !== undefined && value !== "";

export function ValidationSettings({ field, setValidation, setRequired, onSuggest, aiBusy, t, language, allQuestions = [] }) {
  const v = field.validation || {};

  const supportsLength = LENGTH_TYPES.includes(field.type);
  const supportsNumber = field.type === "number";
  const supportsFormat = ["short_text", "long_text", "email", "url", "address"].includes(field.type) || supportsNumber;
  const showsRegex = supportsFormat || ["text", "textarea"].includes(field.type);
  const isPhone = field.type === "phone";

  const lengthOn = isOn(v.minLength) || isOn(v.maxLength);
  const rangeOn = isOn(v.min) || isOn(v.max);
  const patternOn = isOn(v.pattern);

  const patternValid = useMemo(() => {
    if (!patternOn) return true;
    try {
      new RegExp(v.pattern);
      return true;
    } catch {
      return false;
    }
  }, [patternOn, v.pattern]);

  return (
    <div className="space-y-3">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-fg">
          <ShieldCheck className="h-4 w-4 text-brand-500" aria-hidden="true" />
          {t("validation")}
        </span>
        {/* AI feature hidden - retained in code: the "AI suggest" button used to
            live here (onSuggest → suggestValidation). The handler is still passed
            down from FieldSettings, but nothing in the UI can call it anymore. */}
      </div>

      {/* Obligatorio */}
      <Group
        icon={Check}
        title={t("validationGroupRequired")}
        hint={t("validationRequiredHint")}
      >
        <ToggleRow
          label={t("required")}
          description={t("requiredOnHint")}
          checked={!!field.required}
          onChange={(on) => setRequired(on)}
          accent
        />
      </Group>

      {/* Teléfono (solo campos de tipo `phone`) */}
      {isPhone && (
        <Group
          icon={PhoneIcon}
          title={t("validationGroupPhone")}
          hint={t("validationPhoneHint")}
        >
          <PhoneRule
            field={field}
            setValidation={setValidation}
            t={t}
            language={language}
          />
        </Group>
      )}

      {/* Formato */}
      {showsRegex && (
        <Group
          icon={AtSign}
          title={t("validationGroupFormat")}
          hint={t("validationFormatHint")}
        >
          <PresetChips
            fieldType={field.type}
            value={v.pattern}
            onChange={(pattern) => setValidation({ pattern })}
            t={t}
          />
          <ToggleRow
            label={t("enablePattern")}
            checked={patternOn}
            onChange={(on) => setValidation({ pattern: on ? "" : null })}
          />
          <Collapse open={patternOn}>
            <div className="space-y-2 pt-1">
              <Input
                value={v.pattern || ""}
                placeholder="^[A-Za-z ]+$"
                invalid={!patternValid}
                aria-invalid={!patternValid}
                aria-describedby="vs-pattern-hint"
                className="h-9 font-mono text-xs"
                onChange={(e) => setValidation({ pattern: e.target.value })}
              />
              {patternValid ? (
                <p id="vs-pattern-hint" className="text-xs text-muted">
                  {t("patternHint")}
                </p>
              ) : (
                <p
                  id="vs-pattern-hint"
                  role="alert"
                  className="flex items-center gap-1.5 text-xs font-medium text-danger"
                >
                  <CircleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {t("patternInvalid")}
                </p>
              )}
            </div>
          </Collapse>
        </Group>
      )}

      {/* Longitud / límites */}
      {(supportsLength || supportsNumber) && (
        <Group
          icon={supportsNumber ? Hash : Ruler}
          title={t("validationGroupLimits")}
          hint={t("validationLimitsHint")}
        >
          {supportsLength && (
            <>
              {/* Interruptor premium (role="switch") que gobierna la regla de
                  longitud. Al encenderlo sin valores, siembra un máximo por
                  defecto para que la regla quede activa y se pueda ajustar. */}
              <ToggleRow
                label={t("enableLength")}
                checked={lengthOn}
                onChange={(on) => {
                  if (!on) return setValidation({ minLength: null, maxLength: null });
                  if (lengthOn) return;
                  setValidation({
                    minLength: v.minLength ?? null,
                    maxLength: v.maxLength ?? (LENGTH_DEFAULT_MAX[field.type] ?? 100),
                  });
                }}
              />
              <Collapse open={lengthOn}>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <NumberField
                    label={t("minLength")}
                    value={v.minLength}
                    min={0}
                    onChange={(n) => setValidation({ minLength: n })}
                  />
                  <NumberField
                    label={t("maxLength")}
                    value={v.maxLength}
                    min={0}
                    onChange={(n) => setValidation({ maxLength: n })}
                  />
                </div>
              </Collapse>
            </>
          )}

          {supportsNumber && (
            <>
              <ToggleRow
                label={t("enableRange")}
                checked={rangeOn}
                onChange={(on) =>
                  setValidation(
                    on ? { min: v.min ?? null, max: v.max ?? null } : { min: null, max: null },
                  )
                }
              />
              <Collapse open={rangeOn}>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <NumberField
                    label={t("minValue")}
                    value={v.min}
                    onChange={(n) => setValidation({ min: n })}
                  />
                  <NumberField
                    label={t("maxValue")}
                    value={v.max}
                    onChange={(n) => setValidation({ max: n })}
                  />
                </div>
              </Collapse>
            </>
          )}
        </Group>
      )}

      {/* Mensaje propio: solo cuando hay una regla que pueda fallar. */}
      <Collapse open={field.required || lengthOn || rangeOn || patternOn || isPhone}>
        <div className="pt-0.5">
          <Label className="text-xs">{t("errorMessage")}</Label>
          <Input
            value={v.message || ""}
            placeholder={t("defaultMessagePlaceholder")}
            className="h-9"
            onChange={(e) => setValidation({ message: emptyToNull(e.target.value) })}
          />
          <p className="mt-1 text-xs text-muted">{t("customMessageHint")}</p>
        </div>
      </Collapse>

      {/* La comprobación en vivo existe para TODOS los campos: usa el mismo
          FieldRenderer del formulario publicado, así que el autor ve siempre el
          widget real con sus opciones, escala, idioma y validación. */}
      <LivePreview
        key={field.id}
        field={field}
        allQuestions={allQuestions}
        t={t}
        language={language}
      />
    </div>
  );
}

/** Bloque de categoría con rótulo, ayuda y contenedor de cristal suave. */
function Group({ icon: Icon, title, hint, children }) {
  return (
    <section className="rounded-xl border border-line bg-surface-2/40 p-3 transition-colors focus-within:border-brand-500/30">
      <header className="mb-2 flex items-start gap-2">
        <span className="mt-px flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-brand-500/10 text-brand-500">
          {Icon && <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{title}</p>
          {hint && <p className="mt-0.5 text-xs leading-snug text-muted">{hint}</p>}
        </div>
      </header>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

/** Fila con interruptor accesible (role="switch"). */
function ToggleRow({ label, description, checked, onChange, accent = false }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3">
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-fg">{label}</span>
        {description && <span className="block text-xs text-muted">{description}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40",
          checked
            ? accent
              ? "bg-brand-600"
              : "bg-brand-500"
            : "bg-slate-300 dark:bg-slate-600",
        )}
      >
        <motion.span
          layout
          transition={{ type: "spring", stiffness: 520, damping: 32 }}
          className={cn(
            "inline-block h-5 w-5 rounded-full bg-white shadow",
            checked ? "translate-x-5" : "translate-x-0.5",
          )}
        />
      </button>
    </label>
  );
}

/** Animación de despliegue de las reglas activas (respeta reduced-motion). */
function Collapse({ open, children }) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          key="collapse"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-hidden"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Input numérico que distingue "vacío" (null) de 0. */
function NumberField({ label, value, onChange, min }) {
  return (
    <div>
      <Label className="text-xs">{label}</Label>
      <Input
        type="number"
        inputMode="numeric"
        min={min}
        className="h-9"
        value={value ?? ""}
        onChange={(e) => onChange(parseNumber(e.target.value))}
      />
    </div>
  );
}

/**
 * Atajos de formato de un clic. Fijan `pattern` (o confían en el tipo, para
 * email/url el propio validador ya lo comprueba); marcar de nuevo lo quita.
 */
function PresetChips({ fieldType, value, onChange, t }) {
  const presets = [
    { id: "email", icon: Mail, label: t("formatEmail"), pattern: "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$" },
    { id: "url", icon: AtSign, label: t("formatUrl"), pattern: "^https?:\\/\\/.+" },
  ];
  return (
    <div className="flex flex-wrap gap-1.5">
      {presets.map((p) => {
        const active = value === p.pattern;
        const Icon = p.icon;
        return (
          <button
            key={p.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(active ? null : p.pattern)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40",
              active
                ? "border-brand-500/40 bg-brand-500/12 text-brand-600 dark:text-brand-300"
                : "border-line bg-surface text-ink-muted hover:border-brand-500/30 hover:text-fg",
            )}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            {p.label}
            {active && <CircleCheck className="h-3.5 w-3.5" aria-hidden="true" />}
          </button>
        );
      })}
      {fieldType && (
        <span className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 text-xs text-muted">
          <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
          {fieldType}
        </span>
      )}
    </div>
  );
}

/**
 * Reglas de teléfono: "solo números" + cantidad de dígitos por código de país.
 *
 * No añade claves nuevas al esquema: todo se resuelve a `field.validation.pattern`
 * (y, si el autor lo escribe, `message`). El país se deduce del propio patrón
 * guardado, para que al reabrir el campo el selector recupere su estado.
 */
function PhoneRule({ field, setValidation, t, language }) {
  const v = field.validation || {};
  const patternOn = isOn(v.pattern);
  const phone = v.phone || {};

  /* País recuperado: primero de `v.phone.country`; si no, del patrón guardado. */
  const matchedCountry = useMemo(() => {
    if (phone.country) return PHONE_COUNTRIES.find((c) => c.code === phone.country) || null;
    if (!patternOn) return null;
    return (
      PHONE_COUNTRIES.find((c) => {
        const digits = digitsFor(c.code);
        return buildPhonePattern({ digits, dial: c.dial, allowCountryCode: true }) === v.pattern;
      }) || null
    );
  }, [patternOn, v.pattern, phone.country]);

  const isAny = phone.mode === "any" || (!phone.mode && !matchedCountry && patternOn);
  /* País mostrado: manda el guardado (`matchedCountry`) y, mientras no haya uno
     (modo «Cualquier país»), se recuerda la última elección local. Derivarlo así
     —en vez de un `useState` inicial— evita quedarse con el país viejo al
     reabrir o cambiar de campo. */
  const [picked, setPicked] = useState(null);
  const country = matchedCountry?.code || picked || PHONE_COUNTRIES[0].code;

  const selected = PHONE_COUNTRIES.find((c) => c.code === country) || PHONE_COUNTRIES[0];
  const digs = digitsFor(selected.code);

  /* Fija un país concreto: guarda patrón + intención (`validation.phone`). */
  const applyFixed = (next) => {
    setValidation({
      pattern: buildPhonePattern({ digits: digitsFor(next.code), dial: next.dial, allowCountryCode: true }),
      phone: { mode: "fixed", country: next.code },
    });
  };

  /* «Cualquier país»: patrón permisivo; el detalle por país lo hace validatePhone. */
  const applyAny = () => {
    setValidation({ pattern: ANY_PHONE_PATTERN, phone: { mode: "any", country: null } });
  };

  const turnOn = (on) => {
    if (!on) return setValidation({ pattern: null, phone: null });
    // phoneOnly activo: mantiene control por el toggle; si está apagado el patrón se deja null (autosave)
    if (isAny) return applyAny();
    applyFixed(selected);
  };

  const fill = (key, values) =>
    Object.entries(values).reduce((text, [name, replacement]) => text.replace(`{${name}}`, replacement), t(key));
  const digitsWord = `${digitsLabel(digs)} ${language === "es" ? "dígitos" : "digits"}`;
  const sampleDigits = Array.isArray(digs) ? digs[0] : digs;
  const sample = "5".repeat(Math.max(1, Math.min(sampleDigits, 12)));

  return (
    <div className="space-y-2">
      <ToggleRow
        label={t("phoneOnly")}
        description={t("phoneOnlyHint")}
        checked={patternOn}
        onChange={turnOn}
      />

      {/* Selector de país: siempre visible para campos de teléfono, para que el
         autor vea las banderas y elija sin tener que activar primero el toggle. */}
      <div>
        <Label className="text-xs">{t("phoneCountry")}</Label>
        <CountrySelect
          ariaLabel={t("phoneCountry")}
          value={isAny ? "__any" : country}
          onChange={(next) => {
            if (next === "__any") return applyAny();
            const match = PHONE_COUNTRIES.find((c) => c.code === next);
            if (match) {
              setPicked(match.code);
              applyFixed(match);
            }
          }}
          options={[
            { value: "__any", any: true, label: t("phoneAnyCountry") },
            ...PHONE_COUNTRIES.map((c) => ({
              value: c.code,
              code: c.code,
              label: countryLabel(c.code, language),
              dial: c.dial,
            })),
          ]}
          renderTrigger={() => (
            <span className="flex items-center gap-2.5">
              <span className="flex h-4 w-6 shrink-0 items-center justify-center">
                {isAny ? (
                  <Globe className="h-4 w-4 text-muted" aria-hidden="true" />
                ) : (
                  <PhoneFlag code={country} className="h-3.5 w-5 rounded-[2px]" />
                )}
              </span>
              <span className="block truncate">
                {isAny
                  ? t("phoneAnyCountry")
                  : `${countryLabel(selected.code, language)} (+${selected.dial})`}
              </span>
            </span>
          )}
          renderOption={(opt) => (
            <CountryOption
              any={opt.any}
              code={opt.code}
              label={opt.label}
              dial={opt.dial}
            />
          )}
        />
      </div>

      <Collapse open={patternOn}>
        <div className="space-y-2 pt-1">
          <p className="flex items-center gap-1.5 text-xs text-muted">
            <CircleCheck className="h-3.5 w-3.5 shrink-0 text-brand-500" aria-hidden="true" />
            {isAny
              ? fill("phoneCurrentRule", { rule: t("phoneAnyRule") })
              : fill("phoneCurrentRule", { rule: digitsWord })}
          </p>
          {!isAny && (
            <p className="text-xs text-muted">{fill("phonePreview", { dial: selected.dial, sample })}</p>
          )}
          {isAny && <p className="text-xs text-muted">{t("phoneAnyHint")}</p>}
        </div>
      </Collapse>
    </div>
  );
}

/**
 * Caja de prueba en vivo: monta EXACTAMENTE el mismo `FieldRenderer` que
 * pintará el formulario publicado, con el campo tal como lo está editando el
 * autor (opciones, escala y rótulos por paso, columnas de matriz, textos i18n,
 * placeholder, descripción, ayuda, obligatoriedad y reglas). Nada de render
 * paralelo que pueda divergir: si el widget cambia, la prueba cambia con él.
 *
 * Las respuestas viven solo en esta caja (se reinician al cambiar de campo
 * gracias a `key={field.id}`), sin guardar borradores ni tocar el formulario.
 * Si el campo es Municipio y la formación tiene Provincia, se pinta también la
 * Provincia encima para que el enlace `requires` y el borrado al cambiar de
 * provincia funcionen igual que en publicado.
 */
function LivePreview({ field, allQuestions = [], t, language }) {
  const [answers, setAnswers] = useState({});
  const [touched, setTouched] = useState(false);

  const questions = useMemo(() => {
    const list = Array.isArray(allQuestions) && allQuestions.length ? allQuestions : [field];
    return list.some((q) => q?.id === field.id) ? list : [...list, field];
  }, [allQuestions, field]);

  const provinceQuestion = useMemo(
    () =>
      field.type === "municipality"
        ? questions.find((q) => q && getSpecialFieldType(q) === "province")
        : null,
    [field.type, questions],
  );

  const value = answers[field.id];
  const staticField = isStatic(field.type);
  const error = !staticField && touched
    ? liveValidationError(field, value, answers, t, language)
    : null;
  const ok = touched && !error;

  const updateAnswer = (id, val, checkThisField) => {
    // Solo se marca como probado el campo bajo revisión: elegir la Provincia
    // auxiliar no debe disparar «obligatorio» en el Municipio aún intacto.
    if (checkThisField) setTouched(true);
    setAnswers((prev) => {
      const next = { ...prev, [id]: val };
      // FormView.setAnswer: al cambiar de provincia se limpia el municipio.
      if (getSpecialFieldType(questions.find((q) => q?.id === id) || {}) === "province") {
        for (const q of questions) {
          if (getSpecialFieldType(q) === "municipality") next[q.id] = "";
        }
      }
      return next;
    });
  };

  const handleChange = (val, targetField = field) => {
    if (val && typeof val === "object" && !Array.isArray(val) && "id" in val && "value" in val) {
      // Texto adicional de `sameFieldCondition` (`<id>_other`), igual que FormView.
      updateAnswer(val.id, val.value, val.id === field.id || val.id === `${field.id}_other`);
    } else {
      updateAnswer(targetField.id, val, targetField.id === field.id);
    }
  };

  return (
    <div className="rounded-xl border border-line bg-surface/60 p-2.5">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
          {t("livePreview")}
        </span>
        <LiveBadge touched={touched} ok={ok} t={t} />
      </div>

      <div className="space-y-2">
        {provinceQuestion && (
          <FieldRenderer
            field={provinceQuestion}
            value={answers[provinceQuestion.id]}
            onChange={(val) => handleChange(val, provinceQuestion)}
            language={language}
            answers={answers}
            questions={questions}
            t={t}
          />
        )}
        <FieldRenderer
          field={field}
          value={value}
          onChange={handleChange}
          error={error}
          language={language}
          answers={answers}
          questions={questions}
          t={t}
        />
      </div>

      {!staticField && (
        <div className="mt-1 min-h-[1rem]">
          <AnimatePresence mode="wait">
            {ok ? (
              <motion.p
                key="ok"
                initial={{ opacity: 0, y: -3 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                transition={{ duration: 0.16 }}
                className="flex items-center gap-1.5 text-xs font-medium text-success"
              >
                <CircleCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {t("livePreviewPass")}
              </motion.p>
            ) : touched ? null : (
              <motion.p
                key="idle"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="text-xs text-muted"
              >
                {t("livePreviewTryIt")}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

/**
 * Misma validación que FormView.setAnswer / handleSubmit: validateField más la
 * comprobación de autodescripción de Género, que exige texto en `<id>_other`
 * cuando la condición de mismo campo está activa.
 */
function liveValidationError(field, value, answers, t, language) {
  const error = validateField(field, value, t, language);
  if (error) return error;
  if (field.type !== "gender" || !field.visibleIf?.sameFieldCondition) return null;
  const cond = field.visibleIf.sameFieldCondition;
  if (value == null || value === "") return null;
  const match =
    value === cond ||
    (typeof value === "string" &&
      typeof cond === "string" &&
      GENDER_OPTIONS.some(
        (opt) => (opt.es === value || opt.en === value) && (opt.es === cond || opt.en === cond),
      ));
  if (!match) return null;
  const other = answers[`${field.id}_other`];
  if (typeof other === "string" && other.trim() !== "") return null;
  return (
    getCustomValidationMessage(field, language) ||
    formatValidationMessage("requiredError", t, {
      label: getFieldLabel(field, t, language),
    })
  );
}

function LiveBadge({ touched, ok, t }) {
  const label = touched ? (ok ? t("livePreviewPass") : t("livePreview")) : t("livePreviewIdle");
  return (
    <span className="flex items-center gap-1 text-[11px] font-medium text-muted">
      <span
        aria-hidden="true"
        className={cn(
          "inline-block h-1.5 w-1.5 rounded-full transition-colors",
          !touched ? "bg-slate-300 dark:bg-slate-600" : ok ? "bg-success" : "bg-danger",
        )}
      />
      {label}
    </span>
  );
}



