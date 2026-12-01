import { createLucideIcon } from "lucide-react";

/* A sperm cell, drawn on Lucide's 24px grid with its 2px round strokes so it sits with the app's
   other icons. Used for the Breeding tab. */
const Sperm = createLucideIcon("sperm", [
  ["ellipse", { cx: "7.5", cy: "7.5", rx: "4.6", ry: "3.4", transform: "rotate(45 7.5 7.5)", key: "head" }],
  ["path", { d: "M10.9 10.9c1.7 1.7-.3 3.3 1.3 4.9s3.2-.4 4.9 1.3-.3 3.3 1.3 4.9", key: "tail" }],
]);
export default Sperm;
