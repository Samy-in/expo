---
"expo-clipboard": patch
---

[web] `addClipboardListener()` no longer throws `ExpoClipboard.addListener is not a function`. The web clipboard module now extends `NativeModule` and is registered with `registerWebModule()`, so it has the event methods that `addClipboardListener()` and `removeClipboardListener()` call. Clipboard change events are still not emitted on web, so the listener never fires there.
