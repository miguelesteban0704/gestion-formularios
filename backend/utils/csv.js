function escapeCell(value) {
  if (value === null || value === undefined) return "";
  let str = Array.isArray(value) ? value.join("; ") : String(value);
  if (/[",\n\r]/.test(str)) {
    str = `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/* Texto de una etiqueta/i18n guardada en cualquiera de sus formas: string,
   mapa `{ es, en }` o vacío. Solo valen textos no vacíos. */
function textoDe(valor) {
  if (typeof valor === "string" && valor.trim()) return valor;
  if (valor && typeof valor === "object") {
    for (const lang of ["es", "en"]) {
      const texto = valor[lang];
      if (typeof texto === "string" && texto.trim()) return texto;
    }
  }
  return "";
}

function textoOpcion(opcion) {
  if (!opcion || typeof opcion !== "object") return "";
  return (
    textoDe(opcion.label_i18n) ||
    textoDe(opcion.label) ||
    (typeof opcion.value === "string" && opcion.value.trim() ? opcion.value : "")
  );
}

/* Valor de una celda para una pregunta. La Matriz de opciones y la
   Clasificación por escala guardan un mapa `{ [idDeFila]: valor }`: sin
   resolverlo contra la pregunta, la celda salía «[object Object]». Se escribe
   «afirmación: columna» (o puntuación) en el orden del formulario y con los
   textos de la propia pregunta. */
function valorCelda(question, value) {
  if (value === null || value === undefined) return "";
  if (
    (question.type === "likert_matrix" || question.type === "importancia") &&
    typeof value === "object" &&
    !Array.isArray(value)
  ) {
    const opciones = Array.isArray(question.options) ? question.options : [];
    const conditional = question.conditionalOption;
    if (conditional?.id && !opciones.some((o) => o?.id === conditional.id)) {
      opciones.push(conditional);
    }
    const nombreFila = (id) => {
      const opcion = opciones.find((o) => o?.id === id);
      return textoOpcion(opcion) || id;
    };
    const textoColumna = (v) => {
      const columna = (Array.isArray(question.likertColumns) ? question.likertColumns : []).find(
        (c) => Number(c?.value) === Number(v),
      );
      if (!columna) return String(v);
      return textoDe(columna.label_i18n) || textoDe(columna.label) || String(v);
    };
    const keys = Object.keys(value).filter(
      (id) => value[id] !== undefined && value[id] !== null && value[id] !== "",
    );
    const ordenadas = [
      ...opciones.map((o) => o?.id).filter((id) => id && keys.includes(id)),
      ...keys.filter((id) => !opciones.some((o) => o?.id === id)),
    ];
    return ordenadas
      .map((id) => {
        const entrada = value[id];
        if (entrada !== null && typeof entrada === "object") {
          const libre =
            typeof entrada.otherText === "string" && entrada.otherText.trim()
              ? entrada.otherText.trim()
              : "";
          return `${nombreFila(id)}: ${libre || String(entrada.value ?? entrada.priority ?? "")}`;
        }
        const detalle =
          question.type === "likert_matrix" ? textoColumna(entrada) : String(entrada);
        return `${nombreFila(id)}: ${detalle}`;
      })
      .join("; ");
  }
  return value;
}

export function responsesToCsv(form, responses) {
  const answerableQuestions = form.questions.filter(
    (q) => !["section", "heading", "paragraph", "image"].includes(q.type),
  );

  const headers = [
    "Submitted At",
    "Completion Time (s)",
    ...answerableQuestions.map((q) => q.label || "Untitled"),
  ];

  const rows = responses.map((resp) => {
    const byId = new Map(resp.answers.map((a) => [a.questionId, a.value]));
    return [
      new Date(resp.submittedAt).toISOString(),
      resp.completionTime || 0,
      ...answerableQuestions.map((q) => escapeCell(valorCelda(q, byId.get(q.id)))),
    ];
  });

  const lines = [
    headers.map(escapeCell).join(","),
    ...rows.map((r) => r.join(",")),
  ];
  return lines.join("\r\n");
}
