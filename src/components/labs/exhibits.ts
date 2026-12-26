// The exhibits in "Inside Red Oak", in walking order. Add one here and it joins the floor plan.
export const exhibits = [
  { id: "map", name: "The map", says: "Every system and how they depend on each other" },
  { id: "infrastructure", name: "The machines", says: "What runs on our own hardware and what's hosted" },
  { id: "engines", name: "The engines", says: "A closer look at the systems doing the work" },
  { id: "ai-team", name: "The AI team", says: "Which AI does what, and who checks it" },
  { id: "workflows", name: "Follow the workflow", says: "Watch a request move from start to finish" },
  { id: "snapshots", name: "Stack Snapshots", says: "Dated drawings of how a system is built" },
  { id: "technology", name: "The technology", says: "Each tool and the reason it's here" },
  { id: "timeline", name: "The core sample", says: "How one problem led to the next system" },
] as const;
export type ExhibitId = (typeof exhibits)[number]["id"];
