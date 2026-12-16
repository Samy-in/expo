import { NativeModule, type PermissionResponse, PermissionStatus, registerWebModule } from 'expo';

import type { BrightnessEvent } from './Brightness';

type BrightnessEvents = {
  'Expo.brightnessDidChange'(event: BrightnessEvent): void;
};

const noPermissionResponse: PermissionResponse = {
  status: PermissionStatus.UNDETERMINED,
  canAskAgain: true,
  granted: false,
  expires: 'never',
};

// The brightness change event never fires on web, but the module still has to
// provide the event API the JS layer subscribes to.
class ExpoBrightnessModule extends NativeModule<BrightnessEvents> {
  async getPermissionsAsync(): Promise<PermissionResponse> {
    return noPermissionResponse;
  }
  async requestPermissionsAsync(): Promise<PermissionResponse> {
    return noPermissionResponse;
  }
}

export default registerWebModule(ExpoBrightnessModule, 'ExpoBrightness');
