---
'expo-sensors': patch
---

Fixed `Accelerometer` listener methods throwing `this._nativeModule.addListener is not a function` on web by registering the web implementation with `registerWebModule`.
