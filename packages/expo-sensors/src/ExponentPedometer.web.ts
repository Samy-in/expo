import { NativeModule, registerWebModule } from 'expo';

import type { PedometerResult } from './Pedometer';

type PedometerEvents = {
  'Exponent.pedometerUpdate'(result: PedometerResult): void;
};

class ExponentPedometerModule extends NativeModule<PedometerEvents> {
  async isAvailableAsync(): Promise<boolean> {
    return false;
  }
  startObserving() {}
  stopObserving() {}
}

export default registerWebModule(ExponentPedometerModule, 'ExponentPedometer');
