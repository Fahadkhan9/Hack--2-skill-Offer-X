/** Serializable result returned by every server action and rendered by <ActionForm>. */
export type ActionState = {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string[]>;
} | null;
