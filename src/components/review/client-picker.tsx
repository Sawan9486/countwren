"use client";

import { IconCheck, IconChevronDown } from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useReading } from "@/components/reading/provider";
import { MenuItem, Popover } from "@/components/ui/popover";
import type { ReviewDocument } from "@/lib/review/document";

/** Whose document this is. Found by the buyer's name or tax number, and a person can change it. */
export function ClientPicker({
  document,
  readOnly,
}: {
  document: Pick<ReviewDocument, "id" | "clientId" | "clients">;
  readOnly: boolean;
}) {
  const router = useRouter();
  const { toast } = useReading();
  const [chosen, setChosen] = useState(document.clientId);
  const { clients } = document;
  const name = clients.find((client) => client.id === chosen)?.name;
  if (readOnly || clients.length === 0)
    return name ? <p className="mt-0.5 text-ink-muted">For {name}</p> : null;

  async function choose(clientId: string) {
    const before = chosen;
    if (clientId === before) return;
    setChosen(clientId);
    const failed = await fetch(`/api/documents/${document.id}/client`, {
      method: "POST",
      body: JSON.stringify({ clientId }),
    }).then(
      (response) => !response.ok,
      () => true,
    );
    if (!failed) return router.refresh();
    setChosen(before);
    toast("error", "The client couldn't be saved. Try again in a moment.");
  }

  return (
    <Popover
      compact
      align="start"
      label="Clients"
      trigger={
        <button
          type="button"
          className="mt-0.5 flex items-center gap-1 text-left font-semibold text-primary underline-offset-4 hover:underline pointer-coarse:min-h-11"
        >
          {name ? (
            <>
              <span className="sr-only">Client: </span>
              {name}
            </>
          ) : (
            "Choose client"
          )}
          <IconChevronDown size={16} stroke={2} aria-hidden="true" className="shrink-0" />
        </button>
      }
    >
      {clients.map((client) => (
        <MenuItem key={client.id} onClick={() => void choose(client.id)}>
          <span className="flex-1">{client.name}</span>
          {client.id === chosen && (
            <>
              <span className="sr-only">, chosen</span>
              <IconCheck size={16} stroke={2.2} aria-hidden="true" className="text-primary" />
            </>
          )}
        </MenuItem>
      ))}
    </Popover>
  );
}
