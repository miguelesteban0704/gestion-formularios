"use client";

import { useEffect, useId, useRef, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronDown, Search, Check, X, Lock, Unlock, MapPin } from "lucide-react";
import { cn } from "../../lib/utils.js";
import { getDropdownWidth } from "./chronoSelectUtils.js";
import { Tooltip } from "./Tooltip.jsx";
import "./ChronoSelect.css";
import "./Chrono.css";

const DROPDOWN_HEIGHT = 300;

export function ChronoSelect({
  label,
  ariaLabel,
  icon: Icon,
  options = [],
  value,
  onChange = () => {},
  disabled = false,
  placeholder,
  error = false,
  required = false,
  searchable = false,
  tooltip,
  className,
  optionClassName,
  dropdownMinWidth = 0,
  textColor,
  language = "es",
  t,
  id,
  requires, // { id, met, noun, selected }: campo previo del que depende
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [rect, setRect] = useState(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const selectRef = useRef(null);
  const triggerRef = useRef(null);
  const keyboardNav = useRef(false);
  const listboxId = `chrono-select-${useId()}`;
  const optionId = (i) => `${listboxId}-option-${i}`;

  const placeholderText = placeholder ?? (t ? t("placeholder") : "Seleccionar…");

  // `searchText` (p. ej. "Nombre CODE") permite buscar por más campos sin
  // ensuciar el rótulo visible; sin él se busca por `label` como siempre.
  const filtered = options.filter((opt) => {
    if (!query) return true;
    const q = query.toLowerCase();
    return String(opt.searchText ?? opt.label ?? "").toLowerCase().includes(q);
  });

  // Agrupación opcional por `opt.group` (catálogo de entidades por categoría).
  // Los selects sin `group` siguen pintando la lista plana de siempre.
  const groups = [];
  if (filtered.some((opt) => opt.group)) {
    const byGroup = new Map();
    for (const opt of filtered) {
      const key = opt.group ?? "";
      if (!byGroup.has(key)) byGroup.set(key, { label: key, icon: opt.groupIcon, items: [] });
      byGroup.get(key).items.push(opt);
    }
    for (const group of byGroup.values()) groups.push(group);
  }

  // Con listas largas (p. ej. 80+ entidades), la navegación por teclado
  // mantiene visible la opción activa sin que el puntero provoque saltos.
  useEffect(() => {
    if (!isOpen || !keyboardNav.current) return;
    keyboardNav.current = false;
    document.getElementById(`${listboxId}-option-${activeIndex}`)?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, isOpen, listboxId]);

  // Bloqueo por dependencia (p. ej. municipio sin provincia)
  const locked = Boolean(requires) && !requires.met;
  const inactive = disabled && !locked;
  const calm = useReducedMotion();
  const en = language === "en";
  const lockMessage = tooltip || (en ? "Complete the previous field first" : "Completa primero el campo anterior");
  const readyText = `${requires?.noun ?? (en ? "Options" : "Opciones")} ${en ? "available" : "disponibles"}: ${options.length}`;
  const [calling, setCalling] = useState(false);
  const [justUnlocked, setJustUnlocked] = useState(false);
  const wasLocked = useRef(locked);
  const guided = useRef(false);
  const guideTimer = useRef(null);

  useEffect(() => {
    const opened = wasLocked.current && !locked;
    wasLocked.current = locked;
    setJustUnlocked(opened);
    if (locked) setIsOpen(false);
    if (!opened) return;
    setCalling(false);
    if (guided.current) triggerRef.current?.focus({ preventScroll: true });
    guided.current = false;
    const timer = setTimeout(() => setJustUnlocked(false), 2200);
    return () => clearTimeout(timer);
  }, [locked]);

  useEffect(() => () => clearTimeout(guideTimer.current), []);

  // La chispa vuelve hacia el campo previo, lo ilumina y lo abre
  const guide = () => {
    // El destino puede no estar aún en el DOM (p. ej. campo condicionado o
    // render diferido), así que se reintenta un par de frames antes de rendirse.
    const findTarget = () => {
      if (requires?.id) {
        const direct = document.getElementById(requires.id);
        if (direct) return direct;
      }
      // Respaldo: el primer botón cuyo id empiece por `form-province-`
      // (el mismo prefijo que usa FieldRenderer para la Provincia).
      return document.querySelector('button[id^="form-province-"]');
    };
    const target = findTarget();
    if (!target) return;
    guided.current = true;
    setCalling(true);
    target.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
    target.focus({ preventScroll: true });
    target.dataset.beacon = "true";
    clearTimeout(guideTimer.current);
    guideTimer.current = setTimeout(() => {
      setCalling(false);
      delete target.dataset.beacon;
      // Abrir el select de la Provincia si no está ya abierto: el clic
      // sintético dispara el `onClick` de React y despliega el menú.
      if (target.getAttribute("aria-expanded") !== "true") target.click();
    }, 650);
  };

  // Close on click outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (selectRef.current && !selectRef.current.contains(event.target)) {
        if (event.target.closest('[data-dropdown="true"]')) return;
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Escape closes
  useEffect(() => {
    if (!isOpen) return;
    function onKey(event) {
      if (event.key === "Escape") setIsOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen]);

  const positionDropdown = useCallback(() => {
    if (!triggerRef.current) return;
    const trigger = triggerRef.current.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const flip = trigger.bottom + DROPDOWN_HEIGHT > viewportHeight;
    setRect({
      top: flip ? trigger.top - DROPDOWN_HEIGHT - 10 : trigger.bottom + 10,
      left: trigger.left,
      width: trigger.width,
      flip,
    });
  }, []);

  // Reposition while open (scroll/resize)
  useEffect(() => {
    if (!isOpen) return;
    positionDropdown();
    window.addEventListener("scroll", positionDropdown, true);
    window.addEventListener("resize", positionDropdown);
    return () => {
      window.removeEventListener("scroll", positionDropdown, true);
      window.removeEventListener("resize", positionDropdown);
    };
  }, [isOpen, positionDropdown]);

  const handleSelect = (opt) => {
    setIsOpen(false);
    setQuery("");
    onChange(opt.value);
    requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
  };

  const onListKeyDown = (event) => {
    if (!filtered.length) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      keyboardNav.current = true;
      setActiveIndex((i) => Math.min(i + 1, filtered.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      keyboardNav.current = true;
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (event.key === "Home") {
      event.preventDefault();
      keyboardNav.current = true;
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      keyboardNav.current = true;
      setActiveIndex(filtered.length - 1);
    } else if (event.key === "Enter" && filtered[activeIndex]) {
      event.preventDefault();
      handleSelect(filtered[activeIndex]);
    }
  };

  const toggle = () => {
    if (locked) return guide();
    if (disabled) return;
    setIsOpen((prev) => {
      const next = !prev;
      if (next) {
        positionDropdown();
        setActiveIndex(0);
        keyboardNav.current = false;
      }
      return next;
    });
    if (!isOpen && searchable) setQuery("");
  };

  const selectedOpt = options.find((o) => o.value === value);
  const showReadyText = justUnlocked && options.length > 0 && !value && !selectedOpt;
  const dropdownWidth = rect ? getDropdownWidth(rect.width, dropdownMinWidth) : 0;
  const textStyle = textColor ? { color: textColor } : undefined;

  const renderOption = (opt, i) => {
    const isSelected = opt.value === value;
    return (
      <motion.button
        key={opt.value}
        id={optionId(i)}
        type="button"
        role="option"
        aria-selected={isSelected}
        data-active={i === activeIndex ? "true" : undefined}
        onMouseMove={() => setActiveIndex(i)}
        whileHover={{ scale: 1.02, transition: { duration: 0.02 } }}
        onClick={(e) => { e.stopPropagation(); handleSelect(opt); }}
        className={cn(
          "flex w-full items-center gap-3 rounded-xl px-4 py-3 text-base transition-all duration-200 cursor-pointer text-left",
          "lumo-select-option",
          optionClassName,
          i === activeIndex && "bg-slate-50/80 dark:bg-slate-800/70",
          isSelected
            ? "lumo-select-option--selected bg-gradient-to-r from-brand-500/10 to-brand-100/30 border border-brand-500/75 text-brand-700 font-medium shadow-[0_0_20px_rgba(59,130,246,0.15)] dark:bg-brand-900/30 dark:border-brand-700/70 dark:text-brand-300"
            : "border-slate-300 dark:border-slate-600 hover:bg-slate-50/60 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100"
        )}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: Math.min(i, 10) * 0.03, duration: 0.2 }}
      >
        {isSelected && (
          <div className="h-2 w-2 shrink-0 rounded-full bg-brand-600 dark:bg-brand-400" />
        )}
        <Check
          className={cn(
            "h-4 w-4 shrink-0",
            isSelected
              ? "lumo-select-check--checked text-brand-600 dark:text-brand-400"
              : "opacity-0"
          )}
        />
        {opt.icon ?? null}
        <span className="min-w-0 flex-1">
          <span className="block truncate" style={textStyle}>{opt.label}</span>
          {opt.subtitle && (
            <span className="mt-0.5 block truncate text-xs text-fg-muted">{opt.subtitle}</span>
          )}
        </span>
      </motion.button>
    );
  };

  const triggerClasses = cn(
    "chrono-select-trigger relative flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-base transition-all duration-300 bg-white/60 dark:bg-slate-900/50 backdrop-blur-sm",
    "lumo-select-trigger",
    inactive
      ? "cursor-not-allowed bg-slate-200/40 text-slate-400 border-slate-300 dark:bg-slate-800/30 dark:border-slate-600 opacity-70"
      : "cursor-pointer hover:border-brand-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20",
    error
      ? "border-red-500 focus:border-red-500 focus:ring-red-500/20"
      : "border-slate-300 dark:border-slate-600",
    required ? "border-brand-500" : "",
    className,
    locked && "cs-locked",
    locked && error && "cs-locked--error",
    showReadyText && "cs-unlocked",
    calling && "cs-calling"
  );

  const dropdownClasses = cn(
    "max-h-[300px] overflow-auto rounded-2xl border border-slate-300 bg-white/90 backdrop-blur-xl p-1.5 shadow-[0_32px_64px_-16px_rgba(0,0,0,0.18)] dark:border-slate-600 dark:bg-slate-900/85",
    "lumo-select-panel",
    disabled ? "pointer-events-none opacity-0" : ""
  );

  // El tooltip clásico solo se usa en campos sin dependencia
  const wrapped = Boolean(tooltip) && !requires;

  const trigger = (
    <button
      ref={triggerRef}
      id={id}
      type="button"
      disabled={inactive && !wrapped}
      aria-disabled={disabled || locked || undefined}
      onClick={toggle}
      className={triggerClasses}
      aria-label={locked && ariaLabel ? `${ariaLabel}. ${lockMessage}` : ariaLabel}
      aria-haspopup="listbox"
      aria-controls={isOpen ? listboxId : undefined}
      aria-expanded={isOpen}
      onKeyDown={(event) => {
        if (!isOpen) return;
        if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key) || event.key === "Enter") {
          onListKeyDown(event);
        }
      }}
    >
      {locked ? (
        <span className={cn("cs-route", !Icon && "cs-route--bare")}>
          <span className="cs-node cs-node--from" aria-hidden="true">
            <MapPin className="h-4 w-4" />
          </span>
          <span className="cs-route-body">
            <span className="cs-route-title">{lockMessage}</span>
            <span className="cs-thread" aria-hidden="true"><i /></span>
          </span>
          <span className="cs-node cs-node--lock" aria-hidden="true">
            <Lock className="h-4 w-4" />
          </span>
        </span>
      ) : (
        <>
          <div className="cs-main flex items-center gap-3 overflow-hidden">
            {Icon && (
              <div className="shrink-0 flex items-center justify-center w-9 h-9 rounded-xl bg-brand-500/10 dark:bg-brand-900/20 border border-brand-500/20 dark:border-brand-900/30">
                <motion.span
                  key={justUnlocked ? "open" : "icon"}
                  initial={calm || !justUnlocked ? false : { scale: 0.4, rotate: -35 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: "spring", stiffness: 380, damping: 16 }}
                  className="flex text-brand-600 dark:text-brand-400"
                >
                  {justUnlocked ? <Unlock className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
                </motion.span>
              </div>
            )}
            <span className="min-w-0 flex-1 text-left">
              <span
                className={cn(
                  "block truncate text-fg dark:text-slate-100 font-medium",
                  !value && !selectedOpt ? "opacity-60 italic" : ""
                )}
                style={textStyle}
              >
                {selectedOpt?.label || value || (showReadyText ? readyText : placeholderText)}
              </span>
              {selectedOpt?.subtitle && (
                <span className="mt-0.5 block truncate text-xs text-fg-muted">
                  {selectedOpt.subtitle}
                </span>
              )}
            </span>
          </div>
          <span className="cs-trailing flex shrink-0 items-center gap-2">
            {requires?.selected && (
              <motion.span
                key={requires.selected}
                className="cs-chip"
                initial={calm ? false : { opacity: 0, x: -14 }}
                animate={{ opacity: 1, x: 0 }}
              >
                <MapPin className="h-3 w-3 shrink-0" />
                <span className="truncate">{requires.selected}</span>
              </motion.span>
            )}
            <ChevronDown
              className={cn(
                "shrink-0 transition-all duration-300",
                wrapped
                  ? isOpen ? "text-brand-500 rotate-180 scale-110" : "text-ink-muted"
                  : isOpen ? "lumo-chevron--open rotate-180 scale-110" : ""
              )}
            />
          </span>
        </>
      )}
      {justUnlocked && <span className="cs-seal" aria-hidden="true" />}
    </button>
  );

  return (
    <div ref={selectRef} className="w-full">
      {label && (
        <label className="mb-2 block text-sm font-semibold text-fg dark:text-slate-100">
          {label}
          {required && <span className="ml-1 text-red-500">*</span>}
        </label>
      )}

      {wrapped ? (
        <Tooltip content={tooltip} side="top" maxWidth={260} className="w-full">
          {trigger}
        </Tooltip>
      ) : (
        trigger
      )}

      {isOpen && !disabled && !locked && rect && (
        <>
          {createPortal(
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              data-dropdown="true"
              className={cn("z-[9999]", dropdownClasses)}
              style={{
                position: "fixed",
                left: Math.max(8, Math.min(rect.left, window.innerWidth - dropdownWidth - 8)),
                top: rect.top,
                minWidth: dropdownWidth,
                width: dropdownWidth,
                zIndex: 9999,
              }}
            >
              {/* El buscador se mantiene montado aunque no haya coincidencias:
                  si desapareciera con la lista vacía, la persona no podría
                  borrar lo escrito sin cerrar y reabrir el select. */}
              {searchable ? (
                <div className="relative mb-2">
                  <Search
                    className="absolute left-3 top-3 h-4 w-4 opacity-40"
                  />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setActiveIndex(0);
                      keyboardNav.current = false;
                    }}
                    onKeyDown={onListKeyDown}
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={isOpen}
                    aria-controls={listboxId}
                    aria-activedescendant={filtered[activeIndex] ? optionId(activeIndex) : undefined}
                    placeholder={t ? t("search") : "Buscar…"}
                    className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 bg-slate-50/60 dark:bg-slate-800/60 dark:border-slate-600 dark:text-slate-100"
                    autoFocus
                  />
                </div>
              ) : null}

              {filtered.length > 0 ? (
                <div id={listboxId} role="listbox" aria-label={ariaLabel || placeholderText}>
                  {groups.length ? (
                    groups.map((group, gi) => {
                      const start = filtered.indexOf(group.items[0]);
                      return (
                        <div key={group.label || `group-${gi}`} role="group" aria-label={group.label || undefined} className="mb-1 last:mb-0">
                          {group.label && (
                            <p className="flex items-center gap-2 px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
                              {group.icon}
                              <span className="truncate">{group.label}</span>
                              <span className="ml-auto opacity-70">{group.items.length}</span>
                            </p>
                          )}
                          {group.items.map((opt, j) => renderOption(opt, start + j))}
                        </div>
                      );
                    })
                  ) : (
                    filtered.map(renderOption)
                  )}
                </div>
              ) : (
                <div className="px-4 py-3 text-sm opacity-60 text-center dark:text-slate-400 italic">
                  {query ? (t ? t("noMatches") : "Sin coincidencias") : (t ? t("noOptions") : "Sin opciones")}
                </div>
              )}
            </motion.div>,
            document.body
          )}
        </>
      )}

      <span className="sr-only" role="status">{justUnlocked ? readyText : ""}</span>

      {error && (
        <p className="mt-2 text-xs font-medium text-red-500 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}