"use client";
import { useLayoutEffect, useRef, type TextareaHTMLAttributes } from "react";

/* A textarea that shows each line as a bullet point ("• ") while editing.
   The value going in and out is plain text, one point per line (how Brian's sale book copy is stored),
   so the bullets are only on screen and never end up in the saved description.
   Enter starts a new bullet; Backspace at the start of a bullet joins it onto the line above. */

const B = "• ";
const toDisplay = (plain: string) => plain.split("\n").map((l) => B + l).join("\n");

// Turn what's in the box back into plain lines. A line whose bullet was backspaced away ("•text") joins the line above.
function toPlain(display: string) {
  const out: string[] = [];
  display.split("\n").forEach((line, i) => {
    if (line.startsWith(B)) out.push(line.slice(B.length));
    else if (line.startsWith("•") && i > 0) out[out.length - 1] += line.slice(1).replace(/^ /, "");
    else out.push(line.replace(/^•\s?/, ""));
  });
  return out.join("\n");
}
// Characters of real text (not bullet markers) before a position in the box.
const plainLen = (displayPrefix: string) => toPlain(displayPrefix).length;
// Position in the box that has `n` characters of real text before it.
function displayPos(plain: string, n: number) {
  const before = plain.slice(0, n).split("\n");
  return toDisplay(before.join("\n")).length;
}

type Props = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange"> & { value: string; onChange: (plain: string) => void };

export default function BulletText({ value, onChange, ...rest }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const caret = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (caret.current != null && ref.current) { ref.current.setSelectionRange(caret.current, caret.current); caret.current = null; }
  });
  return (
    <textarea ref={ref} {...rest} value={toDisplay(value)}
      onChange={(e) => {
        const raw = e.target.value;
        const plain = toPlain(raw);
        caret.current = displayPos(plain, plainLen(raw.slice(0, e.target.selectionStart)));
        onChange(plain);
      }} />
  );
}
