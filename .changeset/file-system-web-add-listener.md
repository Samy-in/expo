---
"expo-file-system": patch
---

[web] `File.downloadFileAsync()` threw `TypeError: ExpoFileSystem.addListener is not a function` on web whenever `onProgress` or `signal` was passed, because the web module had no `addListener`. It now returns an inert subscription, like the other web stubs in that module, so the call fails the same way it already does without `onProgress`.
