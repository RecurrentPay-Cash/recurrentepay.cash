"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import ChannelHeader from "./channel-header";
import Button from "./ui/button";
import Dialog from "./ui/dialog";
import { Field, Input, Textarea } from "./ui/field";

/** Supportee channel header with inline edit (cover / title / description). */
export default function ChannelManageHeader({
  initialTitle,
  initialDescription,
  initialCover,
}: {
  initialTitle: string;
  initialDescription?: string;
  initialCover?: string;
}) {
  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription ?? "");
  const [cover, setCover] = useState(initialCover ?? "");

  const [open, setOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState(initialTitle);
  const [draftDescription, setDraftDescription] = useState(initialDescription ?? "");
  const [draftCover, setDraftCover] = useState(initialCover ?? "");

  function openEdit() {
    setDraftTitle(title);
    setDraftDescription(description);
    setDraftCover(cover);
    setOpen(true);
  }

  function save() {
    if (draftTitle.trim()) setTitle(draftTitle.trim());
    setDescription(draftDescription);
    setCover(draftCover);
    setOpen(false);
  }

  return (
    <>
      <ChannelHeader
        title={title}
        description={description || undefined}
        cover={cover || undefined}
        action={
          <Button size="sm" variant="secondary" onClick={openEdit}>
            <Pencil className="h-4 w-4" />
            Edit channel
          </Button>
        }
      />

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Edit channel"
        description="Cover, title and description are off-chain metadata."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save}>Save changes</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Title" required>
            {(props) => (
              <Input
                {...props}
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="Channel title"
              />
            )}
          </Field>
          <Field label="Description">
            {(props) => (
              <Textarea
                {...props}
                rows={3}
                value={draftDescription}
                onChange={(e) => setDraftDescription(e.target.value)}
                placeholder="What subscribers get"
              />
            )}
          </Field>
          <Field
            label="Cover image URL"
            hint="Image upload is post-MVP — paste a URL, or leave empty for the gradient."
          >
            {(props) => (
              <Input
                {...props}
                value={draftCover}
                onChange={(e) => setDraftCover(e.target.value)}
                placeholder="https://…"
              />
            )}
          </Field>
        </div>
      </Dialog>
    </>
  );
}