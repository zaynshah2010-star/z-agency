/** Result returned by dashboard server actions. A new object each time, so effects can react to it. */
export type ActionState = { ok?: boolean; error?: string; at?: number } | undefined;

export const success = (): ActionState => ({ ok: true, at: Date.now() });
export const failure = (error: string): ActionState => ({ ok: false, error, at: Date.now() });
