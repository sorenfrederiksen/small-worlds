import type { SoundPlayer } from "./SoundPlayer";

export interface MuteToggleOptions {
  /** Text to set on the element while muted (e.g. "Sound off"). Leaves content alone if omitted. */
  mutedLabel?: string;
  /** Text to set on the element while unmuted (e.g. "Sound on"). */
  unmutedLabel?: string;
}

/**
 * Wire a DOM element (a button, typically) to toggle a {@link SoundPlayer}'s
 * mute state. Reflects the current state on the element via the `aria-pressed`
 * attribute and a `data-muted` attribute (so it can be styled with CSS), and
 * optionally swaps its text.
 *
 * @param target The element, or the id of an element, to wire up.
 * @returns A cleanup function that removes the listener.
 */
export function bindMuteToggle(
  sound: SoundPlayer,
  target: HTMLElement | string,
  options: MuteToggleOptions = {},
): () => void {
  const el =
    typeof target === "string"
      ? typeof document !== "undefined"
        ? document.getElementById(target)
        : null
      : target;
  if (!el) return () => {};

  const reflect = (): void => {
    const muted = sound.muted;
    el.setAttribute("aria-pressed", String(muted));
    el.dataset.muted = String(muted);
    const label = muted ? options.mutedLabel : options.unmutedLabel;
    if (label != null) el.textContent = label;
  };

  const onClick = (): void => {
    sound.muted = !sound.muted;
    reflect();
  };

  el.addEventListener("click", onClick);
  reflect();

  return () => el.removeEventListener("click", onClick);
}
