import { useState } from "react";
import { Share2 } from "lucide-react";
import type { CampusEvent } from "@/data/mockEvents";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

export default function ShareEventButton({ event, showLabel = false }: { event: CampusEvent; showLabel?: boolean }) {
  const [manualCopy, setManualCopy] = useState(false);
  const { toast } = useToast();
  const url = new URL(`/event/${encodeURIComponent(event.id)}`, window.location.origin).href;

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: event.title, text: `Check out ${event.title} by ${event.org.name}!`, url });
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: "Event link copied" });
    } catch {
      setManualCopy(true);
    }
  };

  return (
    <>
      <button
        type="button"
        aria-label="Share event"
        className={showLabel
          ? "flex flex-col items-center gap-1 rounded-full bg-background/80 px-2 py-1.5 tap-highlight-none"
          : "w-10 h-10 rounded-full bg-background/80 backdrop-blur flex items-center justify-center"}
        onClick={(e) => { e.stopPropagation(); void share(); }}
      >
        <Share2 aria-hidden="true" className={showLabel ? "h-6 w-6 sm:h-7 sm:w-7" : "h-5 w-5"} />
        {showLabel && <span className="text-[10px] font-medium">Share</span>}
      </button>
      <Dialog open={manualCopy} onOpenChange={setManualCopy}>
        <DialogContent onClick={(e) => e.stopPropagation()}>
          <DialogHeader>
            <DialogTitle>Share {event.title}</DialogTitle>
            <DialogDescription>Copy this link to send the event.</DialogDescription>
          </DialogHeader>
          <Input aria-label="Event link" readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
        </DialogContent>
      </Dialog>
    </>
  );
}
