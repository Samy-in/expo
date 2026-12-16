---
"expo-brightness": patch
---

Fixed `addBrightnessListener` throwing `addListener is not a function` on web by registering the web module with `registerWebModule`.
