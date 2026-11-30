import { createLucideIcon } from "lucide-react";

/* A cattle ear tag, drawn on Lucide's 24px grid with its 2px round strokes so it sits with the
   app's other icons. Used for the Herd tab. */
const EarTag = createLucideIcon("ear-tag", [
  ["path", { d: "M8 6a4 4 0 0 1 8 0v1.5c0 2.2 1.8 3.7 4 4.2a1.5 1.5 0 0 1 1 1.5V20a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-6.8a1.5 1.5 0 0 1 1-1.5c2.2-.5 4-2 4-4.2Z", key: "tag" }],
  ["circle", { cx: "12", cy: "6", r: ".5", fill: "currentColor", key: "hole" }],
]);
export default EarTag;
