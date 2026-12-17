import { NativeModule, registerWebModule } from 'expo';

class ExpoBarometer extends NativeModule {
  async isAvailableAsync(): Promise<boolean> {
    return false;
  }
  startObserving() {}
  stopObserving() {}
}

export default registerWebModule(ExpoBarometer, 'ExpoBarometer');
