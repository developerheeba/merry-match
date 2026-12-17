export type EventInfo = {
  updated_at: string;
  id: string;
  name: string;
  description: string;
  celebration_date: string;
  gift_budget_min: number;
  gift_budget: number;
  currency: string;
  wishlist_deadline: string;
  reveal_date: string;
  status: "Draft" | "Assignments Generated" | "Published" | "Completed";
  archived: boolean;
  prevent_reciprocal_assignments: boolean;
};
export type Person = {
  id: string;
  name: string;
  email: string;
  registered: boolean;
  active: boolean;
  submitted: boolean;
  revealed: boolean;
};
export type Detail = {
  event: EventInfo;
  people: Person[];
  rules: { id: string; giver_id: string; excluded_receiver_id: string }[];
};
export type Invite = { id: string; key: string };
export type Visit = {
  name: string;
  event: EventInfo;
  today: string;
  ready?: boolean;
  receiver?: string;
  wish?: Record<string, string>;
  preferences?: Record<string, string>;
};
