"use client";

import { useState } from "react";
import { Plus, Share2, PackageOpen } from "lucide-react";
import PlanCard from "./plan-card";
import Button from "./ui/button";
import EmptyState from "./ui/empty-state";
import Dialog from "./ui/dialog";
import ShareLink from "./share-link";
import { Field, Input, Textarea } from "./ui/field";
import PlanWizard from "./plan-wizard";
import type { PlanMessage } from "@/lib/plan-content";
import type { UnitKey } from "@/lib/units";
import type { PeriodUnit } from "@/lib/period";

export interface PlanItem {
  id: string;
  title: string;
  description?: string;
  benefits?: string[];
  amountMinor: string;
  unit: UnitKey;
  periodValue: number;
  periodUnit: PeriodUnit;
  visible: boolean;
  settlementNote?: string;
}

type NewPlan = {
  title: string;
  description?: string;
  amountMinor: string;
  unit: UnitKey;
  periodValue: number;
  periodUnit: PeriodUnit;
};

/** Supportee plan management: hide/restore, add plans, and multiple per-plan locked messages. */
export default function PlanManager({
  initialPlans,
  initialMessages,
  channelId,
}: {
  initialPlans: PlanItem[];
  initialMessages?: Record<string, PlanMessage[]>;
  channelId: string;
}) {
  const [plans, setPlans] = useState(initialPlans);
  const [messages, setMessages] = useState<Record<string, PlanMessage[]>>(
    initialMessages ?? {},
  );
  const [open, setOpen] = useState(false);
  const [sharePlan, setSharePlan] = useState<PlanItem | null>(null);
  const [editing, setEditing] = useState<PlanItem | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftBody, setDraftBody] = useState("");

  function toggle(id: string) {
    setPlans((prev) =>
      prev.map((plan) =>
        plan.id === id ? { ...plan, visible: !plan.visible } : plan,
      ),
    );
  }

  function addPlan(plan: NewPlan) {
    setPlans((prev) => [
      ...prev,
      { id: `plan-new-${Date.now()}`, visible: true, ...plan },
    ]);
    setOpen(false);
  }

  function openContent(plan: PlanItem) {
    setEditing(plan);
    setEditingMsgId(null);
    setDraftTitle("");
    setDraftBody("");
  }

  function closeContent() {
    setEditing(null);
    resetDraft();
  }

  function resetDraft() {
    setEditingMsgId(null);
    setDraftTitle("");
    setDraftBody("");
  }

  function startEdit(message: PlanMessage) {
    setEditingMsgId(message.id);
    setDraftTitle(message.title);
    setDraftBody(message.body);
  }

  function saveDraft() {
    if (!editing) return;
    const title = draftTitle.trim();
    const body = draftBody.trim();
    if (!title || !body) return;
    setMessages((prev) => {
      const list = prev[editing.id] ?? [];
      const next = editingMsgId
        ? list.map((message) =>
            message.id === editingMsgId ? { ...message, title, body } : message,
          )
        : [...list, { id: `msg-${Date.now()}`, title, body }];
      return { ...prev, [editing.id]: next };
    });
    resetDraft();
  }

  function removeMessage(id: string) {
    if (!editing) return;
    setMessages((prev) => ({
      ...prev,
      [editing.id]: (prev[editing.id] ?? []).filter(
        (message) => message.id !== id,
      ),
    }));
    if (editingMsgId === id) resetDraft();
  }

  const visible = plans.filter((plan) => plan.visible);
  const hidden = plans.filter((plan) => !plan.visible);
  const activeMessages = editing ? (messages[editing.id] ?? []) : [];

  function contentLabel(planId: string) {
    const count = messages[planId]?.length ?? 0;
    if (count === 0) return "Add content";
    return `Edit content (${count})`;
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-headline text-ink">Plans</h2>
        <Button size="sm" onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" />
          Add plan
        </Button>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<PackageOpen className="h-8 w-8" />}
          title="No plans yet"
          description="A plan is an off-chain template with terms. Add your first plan to let people subscribe."
          action={
            <Button onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" />
              Add your first plan
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((plan) => {
            const count = messages[plan.id]?.length ?? 0;
            return (
              <PlanCard
                key={plan.id}
                plan={{
                  ...plan,
                  note:
                    count > 0
                      ? `${count} members-only message${count === 1 ? "" : "s"}`
                      : undefined,
                }}
                action={
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => openContent(plan)}
                    >
                      {contentLabel(plan.id)}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setSharePlan(plan)}
                    >
                      <Share2 className="h-4 w-4" />
                      Share
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => toggle(plan.id)}
                    >
                      Hide
                    </Button>
                  </div>
                }
              />
            );
          })}
        </div>
      )}

      {hidden.length > 0 && (
        <div>
          <h3 className="text-label uppercase text-ink-subtle">Hidden plans</h3>
          <div className="mt-2 grid gap-4 opacity-80 sm:grid-cols-2 lg:grid-cols-3">
            {hidden.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                action={
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => toggle(plan.id)}
                  >
                    Restore
                  </Button>
                }
              />
            ))}
          </div>
        </div>
      )}

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Add plan"
        description="A plan is an off-chain template — no wallet, no signing."
        size="lg"
      >
        <PlanWizard periodUnits={["days"]} onCreated={addPlan} />
      </Dialog>

      <Dialog
        open={sharePlan !== null}
        onClose={() => setSharePlan(null)}
        title="Share plan"
        description={sharePlan?.title}
      >
        {sharePlan && (
          <div className="space-y-3">
            <ShareLink url={`/channel/${channelId}/plan/${sharePlan.id}`} />
            <p className="text-body-sm text-ink-muted">
              Opening this link opens the subscribe wizard pre-filled with this
              plan&apos;s terms.
            </p>
          </div>
        )}
      </Dialog>

      <Dialog
        open={editing !== null}
        onClose={closeContent}
        title="Members-only content"
        description={editing?.title}
        size="lg"
      >
        <div className="space-y-4">
          <div>
            <h3 className="text-label uppercase text-ink-subtle">Messages</h3>
            {activeMessages.length === 0 ? (
              <p className="mt-2 text-body-sm text-ink-muted">
                No messages yet. Add one below.
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {activeMessages.map((message) => (
                  <li
                    key={message.id}
                    className="rounded-lg border border-border bg-paper p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-body font-medium text-ink">
                          {message.title}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-body-sm text-ink-muted">
                          {message.body}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => startEdit(message)}
                        >
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => removeMessage(message.id)}
                        >
                          Remove
                        </Button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-border pt-4">
            <h3 className="text-label uppercase text-ink-subtle">
              {editingMsgId ? "Edit message" : "Add a message"}
            </h3>
            <div className="mt-2 space-y-4">
              <Field label="Title" required>
                {(props) => (
                  <Input
                    {...props}
                    value={draftTitle}
                    onChange={(event) => setDraftTitle(event.target.value)}
                    placeholder="e.g. March members post"
                  />
                )}
              </Field>
              <Field
                label="Content"
                required
                hint="Plain text; links (https://…) are allowed."
              >
                {(props) => (
                  <Textarea
                    {...props}
                    rows={4}
                    value={draftBody}
                    onChange={(event) => setDraftBody(event.target.value)}
                    placeholder="Write the members-only content…"
                  />
                )}
              </Field>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              {editingMsgId && (
                <Button variant="secondary" onClick={resetDraft}>
                  Cancel edit
                </Button>
              )}
              <Button
                onClick={saveDraft}
                disabled={!draftTitle.trim() || !draftBody.trim()}
              >
                {editingMsgId ? "Save changes" : "Add message"}
              </Button>
            </div>
          </div>
        </div>
      </Dialog>
    </section>
  );
}