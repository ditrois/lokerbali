export type ActionState = {
  ok: boolean;
  message: string;
  fields?: Record<string, string[]>;
};
export type FormAction = (
  state: ActionState,
  form: FormData,
) => Promise<ActionState>;
export const initialActionState: ActionState = { ok: false, message: "" };
