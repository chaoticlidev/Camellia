import { useState, useEffect } from "react";
import { v4 as uuid } from "uuid";
import {
  REMINDER_TYPES,
  REMINDER_REPEAT,
  type Reminder,
} from "../../db/models";
import { getMedications, getAppointments, upsertReminder } from "../../db/storage";
import { toLocalInputValue, localInputToIso } from "../../engine/reminders";
import type { Medication, Appointment } from "../../db/models";
import { Card } from "../common/Card";
import { Field, Input, TextArea, Select } from "../common/FormElements";
import { Button } from "../common/Button";
import { ChipGroup } from "../common/ChipGroup";

interface ReminderFormProps {
  editingReminder?: Reminder | null;
  prefillType?: "Medication" | "Appointment";
  onSaved: () => void;
  onCancel: () => void;
}

export function ReminderForm({ editingReminder, prefillType, onSaved, onCancel }: ReminderFormProps) {
  const [medications, setMedications] = useState<Medication[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [reminder, setReminder] = useState<Reminder>({
    id: "",
    reminder_type: prefillType ?? "Custom",
    title: "",
    message: null,
    reminder_at: toLocalInputValue(new Date(Date.now() + 3600000).toISOString()),
    repeat: "None",
    enabled: true,
    medication_id: null,
    appointment_id: null,
    created_at: "",
  });
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getMedications().then(setMedications);
    getAppointments().then(setAppointments);
    if (editingReminder) {
      setReminder({
        ...editingReminder,
        reminder_at: toLocalInputValue(editingReminder.reminder_at),
      });
    }
  }, [editingReminder]);

  const update = <K extends keyof Reminder>(key: K, value: Reminder[K]) => {
    setReminder((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  };

  const save = async () => {
    const now = new Date().toISOString();
    const toSave: Reminder = {
      ...reminder,
      id: reminder.id || uuid(),
      title: reminder.title.trim(),
      message: reminder.message?.trim() || null,
      reminder_at: localInputToIso(reminder.reminder_at),
      repeat: reminder.repeat || "None",
      enabled: reminder.enabled ?? true,
      medication_id: reminder.medication_id ?? null,
      appointment_id: reminder.appointment_id ?? null,
      created_at: reminder.created_at || now,
    };
    await upsertReminder(toSave);
    setSaved(true);
    onSaved();
  };

  const handleLinkMedication = (medName: string) => {
    if (medName === "None") {
      update("medication_id", null);
      return;
    }
    const med = medications.find((m) => m.medication_name === medName);
    if (med) {
      update("medication_id", med.id);
      if (!reminder.title) {
        update("title", `Take ${med.medication_name}`);
      }
    }
  };

  const handleLinkAppointment = (eventName: string) => {
    if (eventName === "None") {
      update("appointment_id", null);
      return;
    }
    const appt = appointments.find((a) => a.event_name === eventName);
    if (appt) {
      update("appointment_id", appt.id);
      if (!reminder.title) {
        update("title", appt.event_name);
      }
      // Auto-fill datetime from appointment
      if (appt.date) {
        // If the appointment date is date-only (YYYY-MM-DD), combine with
        // a sensible default time (09:00 local) to produce a proper
        // ISO-8601 datetime.  This avoids timezone-dependent misfiring
        // when `new Date()` parses a bare date string.
        const dt = /[T ]\d{2}:\d{2}/.test(appt.date)
          ? appt.date
          : `${appt.date}T09:00:00`;
        update("reminder_at", dt);
      }
    }
  };

  return (
    <Card title={editingReminder ? "Edit Reminder" : "New Reminder"}>
      <Field label="Reminder type">
        <ChipGroup
          options={REMINDER_TYPES}
          selected={reminder.reminder_type}
          onChange={(v) => update("reminder_type", v as any)}
        />
      </Field>

      <Field label="Title">
        <Input
          placeholder="What is this reminder for?"
          value={reminder.title}
          onChange={(e) => update("title", e.target.value)}
        />
      </Field>

      <Field label="Message (optional)">
        <TextArea
          placeholder="Any extra details..."
          value={reminder.message ?? ""}
          onChange={(e) => update("message", e.target.value || null)}
        />
      </Field>

      <Field label="Date and time">
        <Input
          type="datetime-local"
          value={toLocalInputValue(reminder.reminder_at)}
          onChange={(e) => update("reminder_at", e.target.value)}
        />
      </Field>

      <Field label="Repeat">
        <ChipGroup
          options={REMINDER_REPEAT}
          selected={reminder.repeat}
          onChange={(v) => update("repeat", v as any)}
        />
      </Field>

      {reminder.reminder_type === "Medication" && medications.length > 0 && (
        <Field label="Link to medication (optional)">
          <Select
            options={["None", ...medications.map((m) => m.medication_name)]}
            value={
              reminder.medication_id
                ? medications.find((m) => m.id === reminder.medication_id)?.medication_name ?? "None"
                : "None"
            }
            onChange={(e) => handleLinkMedication(e.target.value)}
          />
        </Field>
      )}

      {reminder.reminder_type === "Appointment" && appointments.length > 0 && (
        <Field label="Link to appointment (optional)">
          <Select
            options={["None", ...appointments.map((a) => a.event_name)]}
            value={
              reminder.appointment_id
                ? appointments.find((a) => a.id === reminder.appointment_id)?.event_name ?? "None"
                : "None"
            }
            onChange={(e) => handleLinkAppointment(e.target.value)}
          />
        </Field>
      )}

      <div style={{ display: "flex", gap: "8px", marginTop: "8px" }}>
        <Button onClick={save}>
          {saved ? "Saved" : editingReminder ? "Update" : "Add Reminder"}
        </Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </Card>
  );
}
