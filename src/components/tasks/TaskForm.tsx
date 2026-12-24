import { useState, useEffect } from "react";
import { v4 as uuid } from "uuid";
import {
  TASK_STATUS,
  TASK_CATEGORIES,
  ENERGY_COSTS,
  type Task,
} from "../../db/models";
import { getTasks, upsertTask } from "../../db/storage";
import { Card } from "../common/Card";
import { Field, Input, Select } from "../common/FormElements";
import { Button } from "../common/Button";
import { ChipGroup } from "../common/ChipGroup";

interface TaskFormProps {
  editingTask?: Task | null;
  parentId?: string | null;
  onSaved: () => void;
  onCancel: () => void;
}

export function TaskForm({ editingTask, parentId, onSaved, onCancel }: TaskFormProps) {
  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [task, setTask] = useState<Task>({
    id: "",
    task_name: "",
    status: "Not Started",
    archive: false,
    category: "For Current Me",
    energy_cost: "Little Energy Needed",
    parent_item: parentId ?? null,
    due_date: null,
    created_at: "",
  });
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getTasks().then(setAllTasks);
    if (editingTask) {
      setTask(editingTask);
    } else {
      setTask((prev) => ({ ...prev, parent_item: parentId ?? null }));
    }
  }, [editingTask, parentId]);

  const update = <K extends keyof Task>(key: K, value: Task[K]) => {
    setTask((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  };

  const save = async () => {
    const now = new Date().toISOString();
    const toSave: Task = {
      ...task,
      id: task.id || uuid(),
      task_name: task.task_name.trim(),
      status: task.status || "Not Started",
      archive: task.archive ?? false,
      category: task.category || "For Current Me",
      energy_cost: task.energy_cost || "Little Energy Needed",
      parent_item: task.parent_item ?? null,
      due_date: task.due_date || null,
      created_at: task.created_at || now,
    };
    await upsertTask(toSave);
    setSaved(true);
    onSaved();
  };

  // Filter parent candidates: exclude self and own subtasks
  const parentCandidates = allTasks.filter(
    (t) =>
      t.id !== task.id &&
      !t.archive &&
      t.parent_item === null,
  );

  return (
    <Card title={editingTask ? "Edit Task" : "New Task"}>
      <Field label="Task name">
        <Input
          placeholder="What needs to be done?"
          value={task.task_name}
          onChange={(e) => update("task_name", e.target.value)}
        />
      </Field>

      <Field label="Category">
        <ChipGroup
          options={TASK_CATEGORIES}
          selected={task.category}
          onChange={(v) => update("category", v as any)}
        />
      </Field>

      <Field label="Energy cost">
        <ChipGroup
          options={ENERGY_COSTS}
          selected={task.energy_cost}
          onChange={(v) => update("energy_cost", v as any)}
        />
      </Field>

      <Field label="Status">
        <Select
          options={TASK_STATUS}
          value={task.status}
          onChange={(e) => update("status", e.target.value as any)}
        />
      </Field>

      <Field label="Due date (optional)">
        <Input
          type="date"
          value={task.due_date ?? ""}
          onChange={(e) => update("due_date", e.target.value || null)}
        />
      </Field>

      {parentCandidates.length > 0 && (
        <Field label="Parent task (optional, for subtasks)">
          <Select
            options={["None", ...parentCandidates.map((t) => t.task_name)]}
            value={
              task.parent_item
                ? parentCandidates.find((t) => t.id === task.parent_item)?.task_name ?? "None"
                : "None"
            }
            onChange={(e) => {
              const name = e.target.value;
              if (name === "None") {
                update("parent_item", null);
              } else {
                const parent = parentCandidates.find((t) => t.task_name === name);
                update("parent_item", parent?.id ?? null);
              }
            }}
          />
        </Field>
      )}

      <div style={{ display: "flex", gap: "8px", marginTop: "8px" }}>
        <Button onClick={save}>
          {saved ? "Saved" : editingTask ? "Update" : "Add Task"}
        </Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </Card>
  );
}
