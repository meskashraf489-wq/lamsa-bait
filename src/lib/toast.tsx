import { useEffect, useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";

export function useToast() {
  const [text, setText] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const show = (message: string) => {
    setText(message);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setText(null), 2800);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return { text, show };
}

export function Toast({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <div className="toast" role="status">
      <CheckCircle2 size={17} />
      <span>{text}</span>
    </div>
  );
}
