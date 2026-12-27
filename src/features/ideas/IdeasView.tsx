import { useMemo, useState, type FormEvent } from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowRightCircle,
  Edit3,
  Lightbulb,
  Plus,
  Search,
  Tag,
  Trash2,
} from "lucide-react";
import { useMeData } from "../../context/MeDataContext";
import { formatHumanDate, getTodayIso } from "../../lib/format";
import {
  DEFAULT_IDEA_CATEGORIES,
  IDEA_STATUS_LABELS,
  PRIORITY_LABELS,
} from "../../lib/labels";
import { GlassModal } from "../../components/ui/GlassModal";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { EmptyState } from "../../components/ui/EmptyState";
import type { Idea, IdeaStatus, Priority } from "../../types/domain";

interface IdeasViewProps {
  onOpenProject: (projectId: string) => void;
}

const ALL_STATUSES: IdeaStatus[] = [
  "nueva",
  "explorando",
  "en_desarrollo",
  "convertida",
  "completada",
  "descartada",
];

export function IdeasView({ onOpenProject }: IdeasViewProps) {
  const {
    ideas,
    categories,
    createIdea,
    updateIdea,
    deleteIdea,
    convertIdeaToProject,
  } = useMeData();

  // Ultra-fast quick capture state
  const [quickTitle, setQuickTitle] = useState("");
  const [quickBusy, setQuickBusy] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<IdeaStatus | "todas">("todas");
  const [priorityFilter, setPriorityFilter] = useState<Priority | "todas">("todas");
  const [showArchived, setShowArchived] = useState(false);

  // Modal editor state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Idea | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("General");
  const [tagsInput, setTagsInput] = useState("");
  const [priority, setPriority] = useState<Priority>("media");
  const [ideaDate, setIdeaDate] = useState(getTodayIso());
  const [status, setStatus] = useState<IdeaStatus>("nueva");

  const [deleteTarget, setDeleteTarget] = useState<Idea | null>(null);
  const [convertTarget, setConvertTarget] = useState<Idea | null>(null);
  const [converting, setConverting] = useState(false);

  const availableCategories = useMemo(() => {
    const custom = categories
      .filter((c) => c.scope === "idea")
      .map((c) => c.name);
    return Array.from(new Set([...DEFAULT_IDEA_CATEGORIES, ...custom]));
  }, [categories]);

  const filteredIdeas = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ideas.filter((idea) => {
      if (idea.is_archived !== showArchived) return false;
      if (statusFilter !== "todas" && idea.status !== statusFilter) return false;
      if (priorityFilter !== "todas" && idea.priority !== priorityFilter) return false;
      if (!q) return true;
      return (
        idea.title.toLowerCase().includes(q) ||
        idea.description.toLowerCase().includes(q) ||
        idea.category.toLowerCase().includes(q) ||
        idea.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [ideas, priorityFilter, search, showArchived, statusFilter]);

  async function handleQuickCapture(e: FormEvent) {
    e.preventDefault();
    if (!quickTitle.trim() || quickBusy) return;
    setQuickBusy(true);
    try {
      await createIdea({ title: quickTitle.trim() });
      setQuickTitle("");
    } finally {
      setQuickBusy(false);
    }
  }

  function openCreateModal() {
    setEditing(null);
    setTitle("");
    setDescription("");
    setCategory("General");
    setTagsInput("");
    setPriority("media");
    setIdeaDate(getTodayIso());
    setStatus("nueva");
    setModalOpen(true);
  }

  function openEditModal(idea: Idea) {
    setEditing(idea);
    setTitle(idea.title);
    setDescription(idea.description);
    setCategory(idea.category);
    setTagsInput(idea.tags.join(", "));
    setPriority(idea.priority);
    setIdeaDate(idea.idea_date);
    setStatus(idea.status);
    setModalOpen(true);
  }

  async function handleSaveModal(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const tags = tagsInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const ok = editing
      ? await updateIdea(editing.id, {
          title: title.trim(),
          description: description.trim(),
          category: category.trim() || "General",
          tags,
          priority,
          idea_date: ideaDate,
          status,
        })
      : Boolean(
          await createIdea({
            title: title.trim(),
            description: description.trim(),
            category: category.trim() || "General",
            tags,
            priority,
            idea_date: ideaDate,
            status,
          }),
        );
    if (ok) setModalOpen(false);
  }

  async function handleConfirmConvert() {
    if (!convertTarget) return;
    setConverting(true);
    try {
      const created = await convertIdeaToProject(convertTarget);
      setConvertTarget(null);
      if (created) onOpenProject(created.id);
    } finally {
      setConverting(false);
    }
  }

  return (
    <div className="me-view-enter" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <header className="me-page-header" style={{ marginBottom: 0 }}>
        <div>
          <p className="me-eyebrow">Laboratorio personal</p>
          <h1 className="me-title">Ideas</h1>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            className="me-btn me-btn-glass me-btn-sm"
            onClick={() => setShowArchived((v) => !v)}
          >
            {showArchived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
            {showArchived ? "Ver activas" : "Archivadas"}
          </button>
          <button type="button" className="me-btn me-btn-primary me-btn-sm" onClick={openCreateModal}>
            <Plus size={15} /> Detallada
          </button>
        </div>
      </header>

      {/* Ultra-Fast Idea Capture */}
      <form
        onSubmit={handleQuickCapture}
        className="glass-surface"
        style={{
          padding: 10,
          display: "flex",
          alignItems: "center",
          gap: 10,
          borderRadius: "var(--radius-pill)",
        }}
      >
        <Lightbulb
          size={18}
          style={{ color: "var(--warning)", marginLeft: 8, flexShrink: 0 }}
        />
        <input
          type="text"
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder="Captura una idea al instante y pulsa Intro…"
          style={{
            flex: 1,
            minWidth: 0,
            border: "none",
            background: "transparent",
            outline: "none",
            fontSize: "1rem",
          }}
        />
        <button
          type="submit"
          className="me-btn me-btn-primary me-btn-sm"
          disabled={!quickTitle.trim() || quickBusy}
        >
          Guardar
        </button>
      </form>

      {/* Search & Filters */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <div className="me-search-bar" style={{ flex: "1 1 240px" }}>
            <Search size={16} style={{ color: "var(--ink-tertiary)" }} />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por título, categoría o etiqueta…"
            />
          </div>
          <select
            className="me-select"
            aria-label="Filtrar por prioridad"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as Priority | "todas")}
            style={{ width: "auto", minWidth: 150, borderRadius: "var(--radius-pill)" }}
          >
            <option value="todas">Todas las prioridades</option>
            <option value="urgente">Urgente</option>
            <option value="alta">Alta</option>
            <option value="media">Media</option>
            <option value="baja">Baja</option>
          </select>
        </div>

        <div className="me-chips">
          <button
            type="button"
            className="me-chip"
            data-active={statusFilter === "todas"}
            onClick={() => setStatusFilter("todas")}
          >
            Todas ({ideas.filter((i) => i.is_archived === showArchived).length})
          </button>
          {ALL_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              className="me-chip"
              data-active={statusFilter === st}
              onClick={() => setStatusFilter(st)}
            >
              {IDEA_STATUS_LABELS[st]}
            </button>
          ))}
        </div>
      </div>

      {/* Ideas Grid */}
      {filteredIdeas.length === 0 ? (
        <EmptyState
          icon={<Lightbulb size={22} />}
          title={showArchived ? "No hay ideas archivadas" : "Aún no hay ideas aquí"}
          description="Usa la barra superior para capturar cualquier pensamiento en segundos, o crea una ficha completa con etiquetas y prioridad."
          action={
            !showArchived && (
              <button type="button" className="me-btn me-btn-primary" onClick={openCreateModal}>
                <Plus size={15} /> Crear primera idea
              </button>
            )
          }
        />
      ) : (
        <div className="me-grid-3">
          {filteredIdeas.map((idea) => (
            <article
              key={idea.id}
              className="glass-surface glass-surface-interactive me-card"
              style={{ display: "flex", flexDirection: "column", gap: 12 }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <span
                    className={`me-badge ${
                      idea.status === "convertida"
                        ? "me-badge-positive"
                        : idea.status === "en_desarrollo"
                          ? "me-badge-accent"
                          : idea.status === "descartada"
                            ? "me-badge-danger"
                            : ""
                    }`}
                  >
                    {IDEA_STATUS_LABELS[idea.status]}
                  </span>
                  <span
                    className={`me-badge ${
                      idea.priority === "urgente"
                        ? "me-badge-danger"
                        : idea.priority === "alta"
                          ? "me-badge-warning"
                          : ""
                    }`}
                  >
                    {PRIORITY_LABELS[idea.priority]}
                  </span>
                </div>
                <span className="me-card-meta tabular">{formatHumanDate(idea.idea_date)}</span>
              </div>

              <div>
                <h3 style={{ margin: "0 0 6px", fontSize: "var(--text-md)", letterSpacing: "-0.015em" }}>
                  {idea.title}
                </h3>
                {idea.description && (
                  <p
                    style={{
                      margin: 0,
                      fontSize: "var(--text-sm)",
                      color: "var(--ink-secondary)",
                      display: "-webkit-box",
                      WebkitLineClamp: 3,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    }}
                  >
                    {idea.description}
                  </p>
                )}
              </div>

              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                <span className="me-badge">{idea.category}</span>
                {idea.tags.map((tag) => (
                  <span key={tag} className="me-badge" style={{ fontWeight: 500 }}>
                    <Tag size={10} /> {tag}
                  </span>
                ))}
              </div>

              <div
                style={{
                  marginTop: "auto",
                  paddingTop: 10,
                  borderTop: "1px solid var(--divider)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                {idea.converted_project_id ? (
                  <button
                    type="button"
                    className="me-btn me-btn-glass me-btn-sm"
                    onClick={() => onOpenProject(idea.converted_project_id!)}
                  >
                    Ver proyecto <ArrowRightCircle size={14} />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="me-btn me-btn-glass me-btn-sm"
                    onClick={() => setConvertTarget(idea)}
                  >
                    <ArrowRightCircle size={14} style={{ color: "var(--accent)" }} />
                    A proyecto
                  </button>
                )}

                <div style={{ display: "flex", gap: 4 }}>
                  <button
                    type="button"
                    className="me-icon-btn"
                    onClick={() => openEditModal(idea)}
                    aria-label="Editar idea"
                  >
                    <Edit3 size={14} />
                  </button>
                  <button
                    type="button"
                    className="me-icon-btn"
                    onClick={() => updateIdea(idea.id, { is_archived: !idea.is_archived })}
                    aria-label={idea.is_archived ? "Restaurar idea" : "Archivar idea"}
                  >
                    {idea.is_archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
                  </button>
                  <button
                    type="button"
                    className="me-icon-btn"
                    onClick={() => setDeleteTarget(idea)}
                    aria-label="Eliminar idea"
                  >
                    <Trash2 size={14} style={{ color: "var(--danger)" }} />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Create / Edit Idea Sheet */}
      <GlassModal
        open={modalOpen}
        title={editing ? "Editar idea" : "Nueva idea"}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="me-btn me-btn-glass" onClick={() => setModalOpen(false)}>
              Cancelar
            </button>
            <button type="submit" form="idea-form" className="me-btn me-btn-primary">
              {editing ? "Guardar cambios" : "Guardar idea"}
            </button>
          </>
        }
      >
        <form id="idea-form" onSubmit={handleSaveModal} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <label className="me-field">
            <span className="me-label">Título</span>
            <input
              className="me-input"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Diseñar aplicación de seguimiento de lectura"
            />
          </label>

          <label className="me-field">
            <span className="me-label">Descripción</span>
            <textarea
              className="me-textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contexto, motivación, próximos pasos o notas…"
            />
          </label>

          <div className="me-form-row me-form-row-2">
            <label className="me-field">
              <span className="me-label">Categoría</span>
              <input
                className="me-input"
                list="idea-categories-list"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
              <datalist id="idea-categories-list">
                {availableCategories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>

            <label className="me-field">
              <span className="me-label">Fecha</span>
              <input
                type="date"
                className="me-input"
                value={ideaDate}
                onChange={(e) => setIdeaDate(e.target.value)}
              />
            </label>
          </div>

          <div className="me-form-row me-form-row-2">
            <label className="me-field">
              <span className="me-label">Prioridad</span>
              <select
                className="me-select"
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
              >
                <option value="baja">Baja</option>
                <option value="media">Media</option>
                <option value="alta">Alta</option>
                <option value="urgente">Urgente</option>
              </select>
            </label>

            <label className="me-field">
              <span className="me-label">Estado</span>
              <select
                className="me-select"
                value={status}
                onChange={(e) => setStatus(e.target.value as IdeaStatus)}
              >
                {ALL_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {IDEA_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="me-field">
            <span className="me-label">Etiquetas (separadas por comas)</span>
            <input
              className="me-input"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="ios, diseño, personal"
            />
          </label>
        </form>
      </GlassModal>

      <ConfirmDialog
        open={Boolean(convertTarget)}
        title="Convertir idea en proyecto"
        description={
          convertTarget
            ? `Se creará el proyecto "${convertTarget.title}" conservando su descripción, categoría y etiquetas originales. La idea quedará vinculada con estado "Convertida en proyecto".`
            : ""
        }
        confirmLabel="Convertir en proyecto"
        busy={converting}
        onConfirm={handleConfirmConvert}
        onCancel={() => setConvertTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Eliminar idea"
        description={`¿Eliminar "${deleteTarget?.title ?? ""}" de forma permanente?`}
        confirmLabel="Eliminar"
        danger
        onConfirm={async () => {
          if (deleteTarget) await deleteIdea(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
