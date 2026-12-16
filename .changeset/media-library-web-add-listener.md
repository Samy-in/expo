---
"expo-media-library": patch
---

[web] `MediaLibrary.addListener()` and `MediaLibrary.removeAllListeners()` threw `TypeError: ExpoMediaLibrary.addListener is not a function` on web, because the web module was still a plain object. It is now a `NativeModule` registered with `registerWebModule`, so both calls resolve and `addListener()` returns a subscription that never fires.
