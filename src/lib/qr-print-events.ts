import { EventEmitter } from "node:events";

const globalForEvents = globalThis as unknown as {
  __tnQrPrintBus?: EventEmitter;
};

export function getQrPrintBus(): EventEmitter {
  if (!globalForEvents.__tnQrPrintBus) {
    const bus = new EventEmitter();
    bus.setMaxListeners(50);
    globalForEvents.__tnQrPrintBus = bus;
  }
  return globalForEvents.__tnQrPrintBus;
}
