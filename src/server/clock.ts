/** Injected time source, so expiry logic can be tested with a fake clock. */
export type Clock = () => Date;

export const systemClock: Clock = () => new Date();
