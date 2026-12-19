// Single source of truth for what gor-mobile relies on in the Google `android` CLI.
// We pin a CAPABILITY CONTRACT (command names), not a binary version — Google
// ships android CLI as always-latest/self-updating, so a version pin is neither
// possible (cask is `version :latest`) nor aligned with their design.

/** Minimum android CLI version gor-mobile expects. Drift below this → brew upgrade. */
export const ANDROID_CLI_FLOOR = "1.1.0";

export interface ContractCommand {
  /** argv prefix that identifies the command, e.g. ["studio", "find-usages"]. */
  command: string[];
  /** gor-mobile workflow phase this serves (orchestration value-add). */
  phase: "research" | "plan" | "execute" | "verify" | "debug" | "meta";
  /** one-line purpose — feeds the thin bridge-skill text. */
  purpose: string;
  /** true if the command may be absent without a hard problem (e.g. needs running IDE). */
  conditional?: boolean;
}

export const ANDROID_CONTRACT: ContractCommand[] = [
  { command: ["describe"], phase: "plan", purpose: "JSON metadata: build targets + APK paths" },
  { command: ["info"], phase: "plan", purpose: "SDK location / environment" },
  { command: ["build"], phase: "execute", purpose: "build a target by build reference" },
  { command: ["install"], phase: "execute", purpose: "deploy without launching" },
  { command: ["run"], phase: "execute", purpose: "build by reference or take APKs, deploy + launch (replaces adb install)" },
  { command: ["sdk", "list"], phase: "execute", purpose: "installed vs available SDK packages" },
  { command: ["sdk", "install"], phase: "execute", purpose: "pull a missing platform" },
  { command: ["screen", "capture"], phase: "verify", purpose: "device screenshot (PNG)" },
  { command: ["screen", "resolve"], phase: "verify", purpose: "annotated-label → tap coords (fallback for nodes without a selector)" },
  { command: ["layout"], phase: "verify", purpose: "UI tree as JSON" },
  { command: ["input", "tap"], phase: "verify", purpose: "tap an element by selector" },
  { command: ["input", "text"], phase: "verify", purpose: "type into an element by selector" },
  { command: ["input", "scroll"], phase: "verify", purpose: "scroll a container, optionally until a target appears" },
  { command: ["input", "swipe"], phase: "verify", purpose: "swipe from an element" },
  { command: ["input", "key"], phase: "verify", purpose: "press a key (back, enter, …)" },
  { command: ["preview", "list"], phase: "verify", purpose: "list @Preview functions of a target" },
  { command: ["preview", "render"], phase: "verify", purpose: "render @Preview functions to PNG without a device or IDE" },
  { command: ["preview", "release"], phase: "verify", purpose: "free the warm preview renderer" },
  { command: ["emulator", "list"], phase: "execute", purpose: "list AVDs" },
  { command: ["emulator", "start"], phase: "execute", purpose: "boot an AVD" },
  { command: ["emulator", "stop"], phase: "execute", purpose: "shut an AVD down" },
  { command: ["docs", "search"], phase: "research", purpose: "search authoritative Android docs" },
  { command: ["docs", "fetch"], phase: "research", purpose: "fetch a doc article" },
  { command: ["skills", "list"], phase: "meta", purpose: "browse Google's optional skill catalog" },
  { command: ["skills", "add"], phase: "meta", purpose: "install an optional Google skill" },
  { command: ["skills", "remove"], phase: "meta", purpose: "remove an optional Google skill" },
  { command: ["init"], phase: "meta", purpose: "install the stock android-cli skill" },
  { command: ["help"], phase: "meta", purpose: "full command list — the fallback when no route fits" },
  // studio group — conditional: needs a running Android Studio (Quail+) instance.
  { command: ["studio", "analyze-file"], phase: "debug", purpose: "IDE-level file inspection", conditional: true },
  { command: ["studio", "find-declaration"], phase: "plan", purpose: "semantic declaration lookup (after ast-index)", conditional: true },
  { command: ["studio", "find-usages"], phase: "plan", purpose: "semantic usage lookup (after ast-index)", conditional: true },
  { command: ["studio", "version-lookup"], phase: "research", purpose: "latest Maven/Android versions", conditional: true },
  // task-specific groups — conditional: a session that never profiles or ships needs none of them.
  { command: ["profiler", "systemtrace"], phase: "debug", purpose: "Perfetto system trace, incl. Compose composition", conditional: true },
  { command: ["profiler", "heapdump"], phase: "debug", purpose: "JVM heap dump", conditional: true },
  { command: ["profiler", "leakcanary"], phase: "debug", purpose: "leak detection via LeakCanary", conditional: true },
  { command: ["analyze"], phase: "verify", purpose: "APK/AAB/AAR report: size, R8, permissions", conditional: true },
  { command: ["profiler", "session"], phase: "debug", purpose: "list / terminate profiling sessions, restore the device", conditional: true },
  { command: ["signals", "crashes"], phase: "debug", purpose: "Crashlytics field crashes (needs android auth login)", conditional: true },
  { command: ["signals", "heaps"], phase: "debug", purpose: "field heap dumps from low-memory events", conditional: true },
  { command: ["signals", "context"], phase: "debug", purpose: "Crashlytics projects and apps (source of --firebase-app)", conditional: true },
  { command: ["auth", "login"], phase: "meta", purpose: "Google sign-in for signals / remote devices (user runs it)", conditional: true },
  { command: ["auth", "status"], phase: "meta", purpose: "signed-in account check before signals / remote devices", conditional: true },
  { command: ["create"], phase: "execute", purpose: "scaffold a new project from a template (greenfield)", conditional: true },
  { command: ["device", "remote"], phase: "verify", purpose: "reserve / connect a remote physical device (user-owned)", conditional: true },
  { command: ["device", "hub"], phase: "verify", purpose: "mirroring window for a person, not a verification step", conditional: true }
];

/** Flat, de-duplicated list of top-level commands that must exist (non-conditional). */
export function requiredTopLevelCommands(): string[] {
  return [...new Set(ANDROID_CONTRACT.filter((c) => !c.conditional).map((c) => c.command[0]!))];
}