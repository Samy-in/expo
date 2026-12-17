import { NativeModule, registerWebModule } from 'expo';

class ExponentMagnetometer extends NativeModule {
  async isAvailableAsync(): Promise<boolean> {
    return false;
  }
}

export default registerWebModule(ExponentMagnetometer, 'ExponentMagnetometer');
