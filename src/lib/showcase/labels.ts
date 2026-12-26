// Words for the showcase's fixed values. Safe to ship to the browser.
import type { Area, Status, Worker } from "./schema";

export const STATUS_LABEL: Record<Status, string> = { working: "Working", building: "In progress", planned: "Planned" };
export const AREA_LABEL: Record<Area, string> = {
  infrastructure: "Infrastructure",
  intelligence: "Intelligence",
  business: "Business",
  education: "Education",
};
export const LINK_LABEL: Record<Worker["link"], string> = { connected: "Connected", "by-hand": "Used by hand", proposed: "Proposed" };
