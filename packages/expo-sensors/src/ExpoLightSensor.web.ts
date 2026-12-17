import { NativeModule, registerWebModule } from 'expo';

class ExpoLightSensor extends NativeModule {
  async isAvailableAsync(): Promise<boolean> {
    return false;
  }
  startObserving() {}
  stopObserving() {}
}

export default registerWebModule(ExpoLightSensor, 'ExpoLightSensor');
