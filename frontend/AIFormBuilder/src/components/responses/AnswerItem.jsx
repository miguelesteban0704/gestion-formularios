import { Copy, Check, Mail, Phone, Clock, Calendar, Hash, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "../../lib/utils.js";
import { copyText } from "../../lib/clipboard.js";
import { answerDisplay } from "../../lib/responseDisplay.js";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { localizedStoredLabel } from "../../lib/i18n.js";
import "./answer-item.css";

const TYPE_ICONS = {
  short_text: SlidersHorizontal,
  email: Mail,
  phone: Phone,
  date: Calendar,
  time: Clock,
  multiple: Hash,
  single: Hash,
  dropdown: Hash,
  yes_no: SlidersHorizontal,
  importancia: SlidersHorizontal,
  scale: SlidersHorizontal,
  number: SlidersHorizontal,
};

export const FIELD_TYPE_LABELS = {
  short_text: "fieldTypeText",
  email: "fieldTypeEmail",
  multiple: "fieldTypeMultiple",
  single: "fieldTypeSingle",
  dropdown: "fieldTypeDropdown",
  date: "fieldTypeDate",
  time: "fieldTypeTime",
  phone: "fieldTypePhone",
  importancia: "fieldTypeScale",
  likert_matrix: "field_likert_matrix",
  scale: "fieldTypeScale",
  yes_no: "fieldTypeYesNo",
  number: "fieldTypeNumber",
};

/**
 * Una respuesta por pregunta: tarjeta premium dividida en una columna
 * índice izquierda y el contenido. El riel izquierdo (`.ans-rail`, en
 * `answer-item.css`) lleva el nodo numerado en capas con su conector, la
 * espina vertical que desciende y la viñeta rombo de cierre; todos los
 * nodos comparten el mismo diseño, respondidos o no. A la derecha, etiqueta, chip de
 * tipo y el valor.
 *
 * Si la respuesta es un array (selección múltiple, casillas), cada opción se
 * renderiza como una fila con viñeta premium alineada verticalmente con el
 * texto, en lugar de un texto pegado por comas ("punto y seguido").
 */
export function AnswerItem({ index, question, answer, copyHandler }) {
  const { t, language } = useLanguage();
  const [copied, setCopied] = useState(false);

  /* Etiqueta guardada localizada: «Edad», «Provincia» o la frase por
     defecto de su tipo se muestran con su clave de LanguageContext en el
     idioma activo; una pregunta redactada por la persona se respeta. */
  const label = localizedStoredLabel(question.label, question.type, t);
  const typeKey = FIELD_TYPE_LABELS[question.type] || "fieldQuestion";
  const typeLabel = t(typeKey);
  const Icon = TYPE_ICONS[question.type] || SlidersHorizontal;

  const rawValue = answer ? answer.value : null;
  const otherText =
    typeof answer?.otherText === "string" && answer.otherText.trim() !== ""
      ? answer.otherText.trim()
      : "";

  const isArray = Array.isArray(rawValue);
  const isAnswered =
    answer &&
    (question.type === "likert_matrix" && rawValue && typeof rawValue === "object" && !isArray
      ? Object.values(rawValue).some((v) => v !== undefined && v !== null && v !== "")
      : isArray
        ? rawValue.length > 0
        : rawValue !== undefined && rawValue !== null && rawValue !== "");

  const items = isArray
    ? rawValue.map((v, i) => {
        const label = String(v ?? "");
        const isOther = /^(otro|otra|otros|otras|other|others)$/i.test(label.trim());
        const display = isOther && otherText ? otherText : label;
        return { key: `${question.id ?? index}-${i}`, label: display, isOther };
      })
    : [];

  const valueText = answer ? answerDisplay(answer, t, question, language) : "";

  const handleCopy = async () => {
    if (!valueText) return;
    const ok = await copyText(valueText);
    setCopied(!!ok);
    toast[ok ? "success" : "error"](ok ? t("copied") : t("copyFailed"));
    copyHandler?.(valueText);
  };

  return (
    <div className="ans-item group" style={{ "--ai": index }}>
      {/* Riel izquierdo premium: nodo numerado en capas con conector, espina
          vertical y rombo de cierre (ver answer-item.css). */}
      <div className="ans-rail">
        <span className="ans-node">{index + 1}</span>
        <span className="ans-spine" aria-hidden="true" />
        <span className="ans-diamond" aria-hidden="true" />
      </div>

      <div className="ans-body relative">
        {/* Etiqueta de la pregunta */}
        <p className="text-[11px] font-medium uppercase tracking-wider text-muted mb-0.5">
          {t("fieldQuestion")}
        </p>
        <p className="text-sm font-semibold text-fg leading-snug break-words">{label}</p>

        {/* Chip de tipo + estado de respuesta */}
        <div className="mt-3 flex items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-default/50 bg-surface-2/70 dark:bg-slate-900/60 px-2 py-0.5 text-[10px] font-medium text-muted">
            <Icon className="h-3 w-3 text-brand-500 dark:text-brand-400" />
            <span>{typeLabel}</span>
          </div>
          <span className={cn(
            "inline-flex h-5 items-center rounded-full px-1.5 text-[10px] font-semibold leading-none",
            isAnswered
              ? "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-800/50"
              : "bg-surface-2/50 text-muted border border-default/50"
          )}>
            {isAnswered ? t("answered") : t("noAnswer")}
          </span>
        </div>

        {/* Valor de la respuesta */}
        <div className="mt-3">
          {isArray && items.length > 0 ? (
            <ul className="space-y-2">
              {items.map((item) => (
                <li key={item.key} className="flex items-center gap-3">
                  {/* Viñeta premium: anillo de marca con punto central */}
                  <div className="relative shrink-0">
                    <div className="h-3.5 w-3.5 rounded-full border border-brand-500/40 bg-brand-50/60 dark:bg-brand-950/40 dark:border-brand-500/30" />
                    <div className="absolute -top-0.5 -left-0.5 h-4 w-4 rounded-full border border-brand-500 bg-transparent" />
                    <div className="absolute top-[30%] left-[30%] h-1 w-1 rounded-full bg-brand-600 dark:bg-brand-400" />
                  </div>
                  <span className="text-sm text-fg leading-relaxed break-words min-w-0">{item.label}</span>
                </li>
              ))}
            </ul>
          ) : valueText ? (
            <div className="relative break-words text-base text-fg leading-relaxed">
              <p className="whitespace-pre-wrap">{valueText}</p>
              <button
                onClick={handleCopy}
                disabled={copied}
                aria-label={t("copyAnswer")}
                title={t("copyAnswer")}
                className={cn(
                  "absolute right-0 top-0 -mr-1 -mt-1 flex h-7 w-7 items-center justify-center rounded-full border border-default bg-white/90 text-muted transition-all duration-200",
                  "hover:bg-brand-50 hover:text-brand-600 dark:bg-white/10 dark:border-white/20 dark:text-slate-400 dark:hover:bg-brand-500 dark:hover:text-white",
                  copied ? "bg-brand-500 text-white border-brand-500" : ""
                )}
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          ) : (
            <p className="text-base text-muted/60 italic">{t("noAnswer")}</p>
          )}
        </div>
      </div>
    </div>
  );
}

export default AnswerItem;
