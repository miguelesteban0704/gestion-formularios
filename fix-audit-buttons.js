const fs = require('fs');

const filePath = 'D:\\My Stuff\\React JS\\AI form builder\\frontend\\AIFormBuilder\\src\\pages\\admin\\Audit.jsx';
const content = fs.readFileSync(filePath, 'utf8');

// Find the exact section to replace - from the grid div to its closing </div>
const startMarker = '            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,auto)] lg:items-end">';
const startIdx = content.indexOf(startMarker);
if (startIdx === -1) {
    console.error('Start marker not found');
    process.exit(1);
}

// Find the closing </div> of the grid (the one at the same level as the opening)
let depth = 0;
let endIdx = -1;
for (let i = startIdx; i < content.length; i++) {
    if (content.substr(i, 5) === '<div>' || content.substr(i, 6) === '<div ') {
        depth++;
    } else if (content.substr(i, 6) === '</div>') {
        depth--;
        if (depth === 0) {
            endIdx = i + 6;
            break;
        }
    }
}

if (endIdx === -1) {
    console.error('End marker not found');
    process.exit(1);
}

const oldSection = content.substring(startIdx, endIdx);
console.log('Found section, length:', oldSection.length);

// Verify it contains our target elements
if (!oldSection.includes('SpotlightTrigger') || !oldSection.includes('Reconectar') || !oldSection.includes('handleManualPurge')) {
    console.error('Section does not contain expected content');
    process.exit(1);
}

const newSection = `            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,auto)] lg:items-end">
              <div className="flex items-center gap-2">
              <SpotlightTrigger
                id={TRIGGER_ID}
                label="Buscar"
                placeholder={activeQuery || "Buscar por acción, actor o IP…"}
                ariaLabel="Buscar en la bitácora"
                onClick={() => setSpotlightOpen(true)}
              />
              </div>
              <div className="flex items-end gap-3">
                <div>
                  <p className="adm-label">Grupo</p>
                  <Segmented
                    ariaLabel="Filtrar por grupo"
                    value={group}
                    onChange={(v) => setGroup(group === v ? "" : v)}
                    options={[
                      { id: "", label: "Todo" },
                      ...GROUPS.map((g) => ({
                        id: g.key,
                        label: g.label,
                        hint: g.hint,
                        icon: g.key === "user"
                            ? <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
                            : g.key === "entity"
                              ? <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                              : <Link2 className="h-3.5 w-3.5" aria-hidden="true" />,
                      })),
                    ]}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={reconnect}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-surface-2 px-3 py-2 text-xs font-semibold text-ink-muted transition hover:bg-brand-500/10 hover:text-brand-600 dark:hover:bg-brand-400/10"
                    title="Reconectar tiempo real"
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden sm:inline">Reconectar</span>
                  </button>
                  {/* Botón de purga manual de bitácora */}
                  <button
                    type="button"
                    onClick={handleManualPurge}
                    disabled={purging}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-surface-2 px-3 py-2 text-xs font-semibold text-ink-muted transition hover:bg-danger/10 hover:text-danger dark:hover:bg-danger/20"
                    title="Ejecutar purga manual de bitácora (últimos 30 días)"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden sm:inline">{purging ? (rt("auditRetentionManualPurge") + "...") : rt("auditRetentionManualPurge")}</span>
                  </button>
                </div>
              </div>
            </div>`;

if (!content.includes(oldSection)) {
    console.error('Old section not found in content!');
    process.exit(1);
}

const newContent = content.replace(oldSection, newSection);
fs.writeFileSync(filePath, newContent, 'utf8');
console.log('File updated successfully');