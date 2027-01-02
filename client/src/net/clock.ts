/** Cooldowns and timers are times of the server's clock, which can be seconds off the one of a phone. */
let ahead = 0;
/** Round trip of the best answer so far, ms. */
let trip = Infinity;

/** What time it is on the server. */
export const serverNow = (): number => Date.now() + ahead;
/** How long to wait before asking again: until one answer came quickly the clock can be seconds wrong, and held skills would pause. */
export const askAgain = (): number => (trip < 250 ? 5000 : 250);
export const askClock = (send: (type: number, message: unknown) => void): void => send(31, { at: Date.now() });
/** The answer left about half the trip ago. One that took long, while a map loads, says little: the quickest counts. */
export function clockAnswer({ at, time }: { at: number; time: number }): void {
  const now = Date.now();
  if (now - at > trip) return;
  trip = now - at;
  ahead = time - (now + at) / 2;
}
