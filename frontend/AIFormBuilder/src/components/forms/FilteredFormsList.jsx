import { useMemo } from "react";
import { FileX2, SearchX } from "lucide-react";
import { useRoleT } from "../../lib/roleI18n.js";
import { FormCard } from "./FormCard.jsx";
import { FormsGrid } from "./FormsGrid.jsx";
import { EmptyState } from "../ui/Feedback.jsx";
import "./FilteredFormsList.css";

/**
 * Listado animado del escaparate: mismo movimiento que el panel (ver
 * `FormsGrid`/`filterMotion.js`) —al filtrar, primero salen las que el
 * filtro retira y luego las demás se deslizan a su nueva celda y las
 * nuevas entran, sin solaparse—. Reutiliza FormCard y EmptyState del
 * sistema (sin duplicar diseño).
 */
export function FilteredFormsList({
  forms = [],
  activeTab = "all",
  searchValue = "",
  onDuplicate,
  onDelete,
  onPatch,
}) {
  const rt = useRoleT();

  const filteredForms = useMemo(() => {
    const q = String(searchValue || "").trim().toLowerCase();
    return forms.filter((form) => {
      // "public"/"private" filtran estrictos; "privado" (unlisted) solo aparece
      // en la pestaña "todos" (no tiene pestaña propia).
      if (activeTab === "public" && form.visibility !== "public") return false;
      if (activeTab === "private" && form.visibility !== "private") return false;
      if (!q) return true;
      return `${form.title || ""} ${form.description || ""}`.toLowerCase().includes(q);
    });
  }, [forms, activeTab, searchValue]);

  const searching = String(searchValue || "").trim().length > 0;
  const emptyMessage = searching
    ? rt("emptyNoMatch")
    : activeTab === "private"
      ? rt("emptyAuthForms")
      : activeTab === "public"
        ? rt("emptyPublicForms")
        : rt("emptyNoForms");

  return (
    <FormsGrid
      forms={filteredForms}
      className="filtered-forms-list__grid"
      empty={
        <div role="status" aria-live="polite">
          <EmptyState
            icon={searching ? SearchX : FileX2}
            title={emptyMessage}
            description=""
          />
        </div>
      }
    >
      {(form, index) => (
        <FormCard
          form={form}
          index={index}
          publicOnly
          guestMode
          onDuplicate={onDuplicate}
          onDelete={onDelete}
          onPatch={onPatch}
        />
      )}
    </FormsGrid>
  );
}
