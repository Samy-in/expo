---
"expo-battery": patch
---

Fixed battery listeners throwing `addListener is not a function` on web by registering the web module with `registerWebModule`.
