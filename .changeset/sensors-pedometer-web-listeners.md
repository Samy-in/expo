---
"expo-sensors": patch
---

Fixed `Pedometer.watchStepCount` throwing `addListener is not a function` on web by registering the web module with `registerWebModule`.
