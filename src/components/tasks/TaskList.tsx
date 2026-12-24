import { useState, useEffect } from "react";
import type { Task, DailyLog } from "../../db/models";
import { ENERGY_COSTS } from "../../db/models";
import {
  getTasks,
  upsertTask,
  deleteTask,
  getDailyLogByDate,
} from "../../db/storage";
import { activeTaskCount, overdueTaskCount, taskEncouragement, getSubtasks, cycleTaskStatus } from "../../engine/formulas";
import { Card } from "../common/Card";
import { Button } from "../common/Button";
import { Input } from "../common/FormElements";
import { ChipGroup } from "../common/ChipGroup";
import { ConfirmModal } from "../common/ConfirmModal";
import { TaskForm } from "./TaskForm";

type ViewMode = "All" | "By Category" | "By Energy" | "Active Only";

export function TaskList() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [view, setView] = useState<ViewMode>("All");
  const [showForm, setShowForm] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [todayLog, setTodayLog] = useState<DailyLog | null>(null);
  const [filter, setFilter] = useState("");

  const loadTasks = async () => {
    const all = await getTasks();
    setTasks(all);
  };

  useEffect(() => {
    loadTasks();
    const today = new Date().toISOString().split("T")[0];
    getDailyLogByDate(today).then(setTodayLog);
    const handler = () => loadTasks();
    window.addEventListener("database-updated", handler);
    return () => window.removeEventListener("database-updated", handler);
  }, []);

  const today = new Date().toISOString().split("T")[0];
  const filteredTasks = filter
    ? tasks.filter((t) => t.task_name.toLowerCase().includes(filter.toLowerCase()))
    : tasks;
  // Top-level tasks only (subtasks are rendered nested under their parents)
  const topLevelTasks = filteredTasks.filter((t) => t.parent_item === null);
  const activeTasks = topLevelTasks.filter((t) => !t.archive && t.status !== "Done");
  const doneTasks = topLevelTasks.filter((t) => t.status === "Done" && !t.archive);
  const archivedTasks = topLevelTasks.filter((t) => t.archive);

  const encouragement = todayLog
    ? taskEncouragement(todayLog.energy, todayLog.mood, todayLog.pain)
    : "Log today's daily entry to see mood-aware encouragement.";

  const handleEdit = (task: Task) => {
    setEditingTask(task);
    setShowForm(true);
  };

  const handleStatusChange = async (task: Task, newStatus: Task["status"]) => {
    await upsertTask({ ...task, status: newStatus });
    await loadTasks();
  };

  const handleArchive = async (task: Task) => {
    await upsertTask({ ...task, archive: true });
    await loadTasks();
  };

  const handleUnarchive = async (task: Task) => {
    await upsertTask({ ...task, archive: false });
    await loadTasks();
  };

  const handleDelete = async () => {
    if (deleteTarget) {
      await deleteTask(deleteTarget);
      await loadTasks();
      setDeleteTarget(null);
    }
  };

  const [subtaskParentId, setSubtaskParentId] = useState<string | null>(null);

  const renderTaskItem = (task: Task, indent: boolean, isSubtask: boolean) => (
    <div
      key={task.id}
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "8px 12px",
        border: "1px solid var(--c-border)", marginBottom: "-1px",
        marginLeft: indent ? "20px" : "0",
        backgroundColor: task.status === "Done" ? "rgba(76, 175, 80, 0.05)" : "transparent",
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: "13px",
            fontWeight: 500,
            color: "var(--c-text)",
            textDecoration: task.status === "Done" ? "line-through" : "none",
            opacity: task.status === "Done" ? 0.6 : 1,
          }}
        >
          {isSubtask ? "  " : ""}{task.task_name}
        </div>
        <div style={{ fontSize: "11px", color: "var(--c-text-muted)", marginTop: "2px" }}>
          {task.category} | {task.energy_cost.replace(" Needed", "")}
          {task.due_date && ` | Due: ${task.due_date}`}
        </div>
      </div>
      <div style={{ display: "flex", gap: "4px", flexShrink: 0 }}>
        <button
          aria-label={`${task.status} status for "${task.task_name}". Activate to change status.`}
          onClick={() => handleStatusChange(task, cycleTaskStatus(task.status))}
          style={{
            padding: "6px 10px",
            minHeight: "32px",
            fontSize: "11px",
            whiteSpace: "nowrap",
            border: "1px solid var(--c-border)",
            borderRadius: "var(--radius)",
            backgroundColor: "var(--c-bg-input)",
            color: "var(--c-text-secondary)",
            cursor: "pointer",
          }}
          title="Click to advance status"
        >
          {task.status}
        </button>
        {!isSubtask && (
          <button
            aria-label={`Add subtask to "${task.task_name}"`}
            onClick={() => {
              setEditingTask(null);
              setSubtaskParentId(task.id);
              setShowForm(true);
            }}
            style={{
              background: "none",
              border: "none",
              color: "var(--c-accent-pink)",
              cursor: "pointer",
              fontSize: "11px",
              padding: "6px 4px",
              minHeight: "32px",
            }}
          >
            + Subtask
          </button>
        )}
        <button
          onClick={() => handleEdit(task)}
          style={{
            background: "none",
            border: "none",
            color: "var(--c-accent-pink)",
            cursor: "pointer",
            fontSize: "11px",
            padding: "2px 4px",
          }}
        >
          Edit
        </button>
        <button
          onClick={() => setDeleteTarget(task.id)}
                aria-label={`Delete task "${task.task_name}"`}
          style={{
            background: "none",
            border: "none",
            color: "var(--c-text-muted)",
            cursor: "pointer",
            fontSize: "14px",
            padding: "2px 4px",
          }}
        >
          x
        </button>
      </div>
    </div>
  );

  const renderTaskRow = (task: Task, indent = false) => {
    const isSubtask = task.parent_item !== null;
    // Fetch this task's subtasks using the engine function
    const subtasks = getSubtasks(tasks, task.id);
    return (
      <>
      {renderTaskItem(task, indent, isSubtask)}
      {subtasks.map((st) => renderTaskItem(st, true, true))}
      </>
    );
};

  const renderTaskGroup = (title: string, taskList: Task[], indent = false) => (
    <div key={title}>
      <div
        style={{
          padding: "8px 12px",
          fontSize: "12px",
          fontWeight: 500,
          color: "var(--c-accent-pink)",
          backgroundColor: "var(--c-bg-card)",
          border: "1px solid var(--c-border)", marginBottom: "-1px",
        }}
      >
        {title} ({taskList.length})
      </div>
      {taskList.map((t) => renderTaskRow(t, indent))}
    </div>
  );

  const viewOptions = ["All", "By Category", "By Energy", "Active Only"] as const;

  return (
    <div style={{ padding: "20px 16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
        <h2 style={{ fontSize: "20px", fontWeight: 500, color: "var(--c-primary-pink)" }}>
          Tasks
        </h2>
        <Button onClick={() => { setEditingTask(null); setSubtaskParentId(null); setShowForm(true); }}>+ New</Button>
      </div>

      {/* Encouragement */}
      <div
        style={{
          backgroundColor: "var(--c-bg-card)",
          border: "1px solid var(--c-border)",
          borderRadius: "var(--radius-lg)",
          padding: "12px 16px",
          marginBottom: "12px",
          fontSize: "13px",
          color: "var(--c-text-secondary)",
          fontStyle: "italic",
        }}
      >
        {encouragement}
      </div>

      {/* Stats */}
      <div style={{ display: "flex", gap: "12px", marginBottom: "12px", fontSize: "12px", color: "var(--c-text-muted)" }}>
        <span>{activeTaskCount(tasks)} active</span>
        <span>{overdueTaskCount(tasks, today)} overdue</span>
        <span>{doneTasks.length} done</span>
      </div>

      {/* View selector */}
      <div style={{ marginBottom: "12px" }}>
        <ChipGroup
          options={viewOptions}
          selected={view}
          onChange={(v) => setView(v as ViewMode)}
        />
      </div>

      {!showForm && tasks.length > 0 && (
        <div style={{ marginBottom: "12px" }}>
          <Input
            aria-label="Search tasks"
            placeholder="Search tasks..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
      )}

      {showForm ? (
        <TaskForm
          editingTask={editingTask}
          parentId={subtaskParentId}
          onSaved={() => { setShowForm(false); setEditingTask(null); setSubtaskParentId(null); loadTasks(); }}
          onCancel={() => { setShowForm(false); setEditingTask(null); setSubtaskParentId(null); }}
        />
      ) : (
        <>
          {/* Active tasks */}
          {view === "All" && (
            <Card>
              {activeTasks.length === 0 && doneTasks.length === 0 ? (
                <p style={{ color: "var(--c-text-muted)", textAlign: "center", padding: "20px 0" }}>
                  No active tasks. Tap "+ New" to add one.
                </p>
              ) : (
                <>
                  {renderTaskGroup("Not Started", activeTasks.filter((t) => t.status === "Not Started"))}
                  {renderTaskGroup("In Progress", activeTasks.filter((t) => t.status === "In Progress"))}
                  {renderTaskGroup("Waiting On Someone Else", activeTasks.filter((t) => t.status === "Waiting On Someone Else"))}
                  {doneTasks.length > 0 && renderTaskGroup("Done", doneTasks)}
                </>
              )}
            </Card>
          )}

          {view === "By Category" && (
            <Card>
              {["For Current Me", "For Future Me", "Ask for Help"].map((cat) => {
                const catTasks = activeTasks.filter((t) => t.category === cat);
                return catTasks.length > 0 ? renderTaskGroup(cat, catTasks) : null;
              })}
              {activeTasks.length === 0 && (
                <p style={{ color: "var(--c-text-muted)", textAlign: "center", padding: "20px 0" }}>No active tasks.</p>
              )}
            </Card>
          )}

          {view === "By Energy" && (
            <Card>
              {ENERGY_COSTS.map((cost) => {
                const costTasks = activeTasks.filter((t) => t.energy_cost === cost);
                return costTasks.length > 0 ? renderTaskGroup(cost, costTasks) : null;
              })}
              {activeTasks.length === 0 && (
                <p style={{ color: "var(--c-text-muted)", textAlign: "center", padding: "20px 0" }}>No active tasks.</p>
              )}
            </Card>
          )}

          {view === "Active Only" && (
            <Card>
              {activeTasks.length === 0 ? (
                <p style={{ color: "var(--c-text-muted)", textAlign: "center", padding: "20px 0" }}>
                  No active tasks. All caught up!
                </p>
              ) : (
                activeTasks.map((t) => renderTaskRow(t))
              )}
            </Card>
          )}

          {/* Archived */}
          {archivedTasks.length > 0 && (
            <Card title="Archived">
              {archivedTasks.slice(0, 5).map((t) => (
                <div key={t.id} style={{ display: "flex", justifyContent: "space-between", padding: "6px 12px", border: "1px solid var(--c-border)", marginBottom: "-1px" }}>
                  <span style={{ fontSize: "12px", color: "var(--c-text-muted)", textDecoration: "line-through" }}>
                    {t.task_name}
                  </span>
                  <button
                    onClick={() => handleUnarchive(t)}
                    style={{ background: "none", border: "none", color: "var(--c-accent-pink)", cursor: "pointer", fontSize: "11px" }}
                  >
                    Restore
                  </button>
                </div>
              ))}
            </Card>
          )}
        </>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title="Delete Task?"
        message="This will permanently remove this task."
        confirmLabel="Delete"
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
