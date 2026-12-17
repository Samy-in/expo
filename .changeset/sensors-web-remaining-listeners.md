---
"expo-sensors": patch
---

[web] The gyroscope, device motion, magnetometer, uncalibrated magnetometer, light sensor and barometer web modules now extend `NativeModule` and are registered with `registerWebModule()`, so `addListener()`, `removeAllListeners()` and `listenerCount()` work instead of throwing `TypeError: this._nativeModule.addListener is not a function`. Gyroscope and device motion now emit through the registered module, so their listeners actually fire on web.
