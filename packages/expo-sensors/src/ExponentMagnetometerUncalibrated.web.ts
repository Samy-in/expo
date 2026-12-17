import { NativeModule, registerWebModule } from 'expo';

class ExponentMagnetometerUncalibrated extends NativeModule {
  async isAvailableAsync(): Promise<boolean> {
    return false;
  }
  startObserving() {}
  stopObserving() {}
}

export default registerWebModule(
  ExponentMagnetometerUncalibrated,
  'ExponentMagnetometerUncalibrated'
);
