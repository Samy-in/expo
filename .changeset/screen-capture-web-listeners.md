---
"expo-screen-capture": patch
---

Fixed `addScreenshotListener` throwing `addListener is not a function` on web by registering the web module with `registerWebModule`.
