import { NativeModule, registerWebModule } from 'expo';

type ScreenCaptureEvents = {
  onScreenshot(): void;
};

// Screen capture cannot be prevented or detected on web, so this module only
// exists to provide the event API the JS layer subscribes to.
class ExpoScreenCaptureModule extends NativeModule<ScreenCaptureEvents> {}

export default registerWebModule(ExpoScreenCaptureModule, 'ExpoScreenCapture');
