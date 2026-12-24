import { useState, useEffect } from "react";
import type { Task } from "../../db/models";
import { getTasks, upsertTask, deleteTask } from "../../db/storage";
import { taskEncouragement } from "../../engine/formulas";
import { getDailyLogByDate } from "../../db/storage";
import type { DailyLog } from "../../db/models";
import { Card } from "../common/Card";
import { Button } from "../common/Button";
import { ConfirmModal } from "../common/ConfirmModal";
import { TaskForm } from "./TaskForm";

type BoardColumn = {
  status: Task["status"];
  label: string;
  color: string;
};

const COLUMNS: BoardColumn[] = [
  { status: "Not Started", label: "Not Started", color: "var(--c-text-muted)" },
  { status: "In Progress", label: "In Progress", color: "var(--c-accent-pink)" },
  { status: "Waiting On Someone Else", label: "Waiting", color: "var(--c-warm-accent)" },
  { status: "Done", label: "Done", color: "var(--c-green)" },
];

export function TaskBoard() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [subtaskParentId, setSubtaskParentId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [todayLog, setTodayLog] = useState<DailyLog | null>(null);

  const loadTasks = async () => {
    const all = await getTasks();
    setTasks(all.filter((t) => !t.archive));
  };

  useEffect(() => {
    loadTasks();
    const today = new Date().toISOString().split("T")[0];
    getDailyLogByDate(today).then(setTodayLog);
    const handler = () => loadTasks();
    window.addEventListener("database-updated", handler);
    return () => window.removeEventListener("database-updated", handler);
  }, []);

  const moveTask = async (task: Task, newStatus: Task["status"]) => {
    await upsertTask({ ...task, status: newStatus });
    await loadTasks();
  };

  const handleDelete = async () => {
    if (deleteTarget) {
      await deleteTask(deleteTarget);
      await loadTasks();
      setDeleteTarget(null);
    }
  };

  const encouragement = todayLog
    ? taskEncouragement(todayLog.energy, todayLog.mood, todayLog.pain)
    : "";

  return (
    <div style={{ padding: "20px 16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
        <h2 style={{ fontSize: "20px", fontWeight: 500, color: "var(--c-primary-pink)" }}>
          Task Board
        </h2>
        <Button onClick={() => { setEditingTask(null); setSubtaskParentId(null); setShowForm(true); }}>+ New</Button>
      </div>

      {encouragement && (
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
      )}

      {showForm ? (
        <TaskForm
          editingTask={editingTask}
          parentId={subtaskParentId}
          onSaved={() => { setShowForm(false); setEditingTask(null); setSubtaskParentId(null); loadTasks(); }}
          onCancel={() => { setShowForm(false); setEditingTask(null); setSubtaskParentId(null); }}
        />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {COLUMNS.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col.status);
            return (
              <div key={col.status}>
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 500,
                    color: col.color,
                    marginBottom: "6px",
                    paddingLeft: "4px",
                  }}
                >
                  {col.label} ({colTasks.length})
                </div>
                <div
                  style={{
                    backgroundColor: "var(--c-bg-card)",
                    border: "1px solid var(--c-border)",
                    borderRadius: "var(--radius-lg)",
                    padding: "4px",
                    minHeight: "40px",
                  }}
                >
                  {colTasks.length === 0 ? (
                    <p style={{ color: "var(--c-text-muted)", fontSize: "12px", textAlign: "center", padding: "12px" }}>
                      No tasks
                    </p>
                  ) : (
                    colTasks.map((task) => (
                      <div
                        key={task.id}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "8px 10px",
                          border: "1px solid var(--c-border)", marginBottom: "-1px",
                          backgroundColor: task.status === "Done" ? "rgba(76, 175, 80, 0.05)" : "transparent",
                        }}
                      >
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: "13px",
                              color: "var(--c-text)",
                              textDecoration: task.status === "Done" ? "line-through" : "none",
                              opacity: task.status === "Done" ? 0.6 : 1,
                            }}
                          >
                            {task.task_name}
                          </div>
                          <div style={{ fontSize: "10px", color: "var(--c-text-muted)", marginTop: "1px" }}>
                            {task.category}
                            {task.due_date && ` | Due: ${task.due_date}`}
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: "2px", flexShrink: 0 }}>
                          {col.status !== "Done" && (
                            <button
                              aria-label={`Move "${task.task_name}" to next column`}
                              onClick={() => {
                                const nextIdx = COLUMNS.findIndex((c) => c.status === col.status) + 1;
                                if (nextIdx < COLUMNS.length) {
                                  moveTask(task, COLUMNS[nextIdx].status);
                                }
                              }}
                              style={{
                                padding: "2px 6px",
                                fontSize: "10px",
                                border: "1px solid var(--c-border)",
                                borderRadius: "var(--radius)",
                                backgroundColor: "var(--c-bg-input)",
                                color: "var(--c-text-secondary)",
                                cursor: "pointer",
                              }}
                              title="Move to next column"
                            >
                              &gt;
                            </button>
                          )}
                          {task.status !== "Done" && (
                            <button
                              aria-label={`Add subtask to "${task.task_name}"`}
                              onClick={() => { setEditingTask(null); setSubtaskParentId(task.id); setShowForm(true); }}
                              style={{
                                background: "none",
                                border: "none",
                                color: "var(--c-accent-pink)",
                                cursor: "pointer",
                                fontSize: "10px",
                                padding: "6px 4px",
                                minHeight: "32px",
                              }}
                            >
                              + Sub
                            </button>
                          )}
                          <button
                            onClick={() => { setEditingTask(task); setShowForm(true); }}
                            style={{
                              background: "none",
                              border: "none",
                              color: "var(--c-accent-pink)",
                              cursor: "pointer",
                              fontSize: "10px",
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
                              fontSize: "12px",
                              padding: "2px 4px",
                            }}
                          >
                            x
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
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
