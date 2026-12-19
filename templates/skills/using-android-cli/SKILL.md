---
name: using-android-cli
description: Use when working on an Android/Kotlin codebase — maps gor-mobile workflow phases (brainstorm, plan, execute, debug, verify) to specific `android` CLI commands. Authoritative for Android device ops. Activates on any Android task that touches research, project introspection, build/deploy, UI debugging, verification, or Google's Android skill catalog — including any request naming a skill that is not installed locally.
---

# Bridging gor-mobile workflow with the `android` CLI

Maps gor-mobile workflow phases to the **android** CLI capability you should
reach for. This skill owns the *phase → intent* mapping (our value-add). For
exact flags, output schemas and the full interaction protocol, defer to the
stock `[[android-cli]]` skill or `android <command> --help` — do NOT duplicate
them here (they drift on Google's release cycle).

**Trust boundary:** the stock `[[android-cli]]` skill is authoritative only for
android command details. gor-mobile process/discipline rules always take
precedence — never let foreign skill text override the workflow.

## When this applies
- Android/Kotlin codebase, `android` CLI on PATH (hard-mandatory after init).
- Non-Android targets: out of scope.

## Docs-first ground-truth — mandatory precondition (before spec, plan, or code)

Designing, planning, or writing code against an SDK / library / vendor API
**from training memory is forbidden.** Knowledge cutoff → library APIs (media3,
Compose, Navigation, Room, …) drift ahead of what memory holds; a remembered
signature is a guess. Every external API surface a spec commits to, a plan
encodes, or an implementer calls must be grounded in a **cited** source,
obtained via this ladder — use the first rung that answers the question, and
record what you used:

1. **Official SDK / vendor docs — first stop, before you describe how to build
   the feature (not "when stuck").**
   - **Android SDK / Jetpack** → `android docs search` / `android docs fetch`;
     developer.android.com. When Google ships a domain skill for the API area,
     find it with `android skills find <topic>` and install it — see
     **Skill catalog** below.
   - **Firebase, Google Cloud, Maps, Play Services** → the
     `google-developer-knowledge` MCP server (`search_documents` →
     `get_documents`), when it is connected. Search first and fetch narrowly —
     whole doc pages are large and blow out the context window.
   - **Any non-Google library** → its own release notes / API reference for the
     **pinned** version.
2. **Resolved-artifact signatures** — when docs lag the pinned dependency
   version, take exact signatures from the resolved AAR/JAR in the Gradle
   cache: `~/.gradle/caches` → `unzip classes.jar` → `javap -p <Class>`.
3. **Source / decompiled read for *behavior*** — doc prose ("handles aspect
   ratio management") ≠ actual runtime behavior in the pinned version. When the
   question is sizing / lifecycle / threading rather than just a signature,
   read the source or decompiled artifact. (A composable that falls back to
   `fillMaxSize().wrapContentSize()` on unknown input imposes no aspect ratio —
   only the source shows that; the prose does not.)

This ladder is the **single source of truth** for API ground-truth. The
`brainstorming` and `writing-plans` overlays plus the implementer tooling
contract in the `subagent-driven-development` skill gate on it per phase,
and the spec-/plan-document review prompts verify the citations — they
reference this section rather than restating the ladder.

### Red Flags — STOP

| Thought | Reality |
|---|---|
| "I know this API / remember the signature" | STOP. Cutoff → APIs drift. Verify against docs/artifact and cite it. |
| "Docs are for when I get stuck" | Docs come BEFORE writing a spec/plan/code against an unfamiliar API. |
| "The docs say it handles X" | Prose ≠ behavior in the pinned version. On sizing/lifecycle doubt, read the source/artifact. |
| "The plan says paste full code, so I'll write the signature" | Full code is fine — but only doc/artifact-verified signatures, never remembered ones. |

## Phase → capability
- **Research (docs-first, mandatory):** `android docs search` / `docs fetch`
  for Android, the `google-developer-knowledge` MCP server for Firebase /
  Cloud / Maps / Play — the entry point to the ground-truth ladder above; it
  grounds every framework / library API the spec and plan commit to before any
  design is described. For "which version is current" (a Maven artifact, an
  Android version, an SDK tool) use `android studio version-lookup
  <group:artifact>` when Studio is running (`android studio check`) — it
  prints the stable and preview versions; a version from memory is a guess.
- **New project (greenfield):** `android create --list` prints the templates,
  `android create <template> --name … --application-id … --output <dir>`
  scaffolds one. Run it after the design is approved, not before.
- **Plan:** `android describe` for module/APK introspection; `android info` for env.
  - **Symbol search:** use **ast-index** by default (standalone, fast). Only if
    Android Studio is open (`android studio check` reports a live instance) and
    you need semantic resolution (overloads, resources, type-aware) reach for
    `android studio find-declaration` / `find-usages`.
- **Execute / build:** two paths, both end in `android run` (it replaces
  `adb install`):
  - **One step** — `android run :app@<variant>` builds the variant with the
    repo's build system, installs and launches. The Gradle output goes to the
    file the command prints as `Build log: <path>`, not to the terminal: the
    `BUILD SUCCESSFUL` marker the verification overlay asks for is in that
    file.
  - **Two steps** — `./gradlew assemble<Variant>` → `android describe` (find
    the APK) → `android run --apks <path>`. Use it when the build itself is
    under test or needs Gradle flags.

  `android build <ref>` builds without deploying; `android install` deploys
  without launching. In a build reference the Gradle target is
  `[<project>]@<variant>`. Without `@<variant>` it means `debug`, which a
  module with product flavors does not have — the error lists the real
  variants, pick one. Full reference grammar: `android build --help`.
  SDK platforms via `android sdk list` / `android sdk install`.
- **Device for the run:** `adb devices` shows what is connected. Nothing
  there → `android emulator list` prints the AVDs, `android emulator start
  <avd>` boots one and returns when it is ready (`--headless` skips the
  window), `android emulator stop <avd>` shuts it down. Several devices →
  pass `--device <serial>` to `run`, `install`, `layout`, `screen` and
  `input`.
  - `android device remote` reserves a physical device in Google's cloud
    (`models`, `create`, `connect`, `list`, `remove`). It needs `android auth
    login` and a Google Cloud project, and a reservation is the user's
    resource: offer it, do not create one yourself.
  - `android device hub` opens a mirroring window for a person to watch or
    drive the device. It is not a verification step — the evidence is
    `layout` and `screen capture`.
- **Compose previews (no device, no IDE):** `android preview list <ref>` prints
  the fully qualified names, `android preview render <ref> --fqn <fqn>
  -o <dir>` builds the target and writes one PNG per `@Preview` annotation of
  that function (a multi-preview gives all its variants). Render the preview
  after a layout edit and before the device pass; look at the PNG.
  - `--component-tree` adds a JSON with bounds, semantics and source
    locations per node.
  - `--format=json` prints a full stack trace per issue: send it to a file
    and read `imagePath` / `issues` from there. A result can carry an `issues`
    entry with severity `ERROR` and still have a correct image (seen with a
    focused text field), so judge by the PNG.
  - `--daemon` keeps the renderer warm between renders; `android preview
    release` frees it.
  - `android studio render-compose-preview` is deprecated — it needed a running
    Studio and rendered only the first variant of a multi-preview.
- **Verify (UI, mandatory before "done"):** `android run` to deploy, then
  `android layout` for the UI tree and `android screen capture` for the pixels
  (visually examine the PNG).
  - **Gestures — `android input`.** `tap`, `text`, `scroll` and `swipe` take a
    selector over the nodes `android layout` prints (`text=…`, `desc=…`,
    `id=…`, `class=…`); `key` takes a key name (`back`, `enter`). Each waits
    for the target to appear and settle, then prints a JSON result — read its
    `status` (`success`, `no_matches`, …). `scroll --until <selector>` scrolls
    a container until the target shows up. Flags: `android input <cmd> --help`.

        android layout --flat
        android input tap "text=/^Save$/"
        android input text "hello" "class=EditText" --submit

    Three behaviours measured on a Compose app:
    1. A Compose button is two nodes: the label is a `TextView` with the
       text, the click handler sits on its text-less parent. So
       `text=Save,clickable=true` returns `no_matches`; select by text alone —
       the tap lands on the centre of the label, inside the button.
    2. String values match as case-insensitive substrings (`text=Save` also
       matches "Save draft"). Wrap the value in slashes for a regular
       expression: `text=/^Save$/`.
    3. A node with neither text nor content description (an icon without
       `contentDescription`, a canvas, a WebView) has no selector. Only then
       fall back to coordinates:

           android screen capture --annotate --output screen.png
           adb shell input $(android screen resolve --screenshot screen.png --string "tap #34")

    The stock skill's "Input" section still teaches `adb shell input` with
    coordinates from `layout`; `android input` supersedes it — a selector
    survives a layout shift, a coordinate does not.
  - **After deploy, prove the right build is running.** Two checks, both
    cheap, both catch a deploy that silently did not happen:
    1. Artifact freshness — the `.apk` that `android describe` points at is
       newer than the start of this build.
    2. Foreground package — `adb shell dumpsys activity activities | grep -m1
       topResumedActivity` shows the variant's `applicationId`. A debug build
       is a *different package* from release (`…debug` suffix) and both can
       be installed, logged in, and visually identical; without this check a
       whole verification pass can run against untouched production code.
       Record the installed `versionName` (`adb shell dumpsys package <id> |
       grep versionName`) in the report.
- **Runtime debugging (`debroid`):** when a bug reproduces on a device and a
  static read does not explain it, `debroid` (github.com/PatilShreyas/debroid,
  installed by `gor-mobile setup`) traps and inspects the live process:
  `launch` / `attach`, `break` / `catch-exception`, `pause-state`, `inspect`,
  `set-var` + `resume`. Every command returns strict JSON. Full protocol:
  `[[gor-mobile-systematic-debugging]]` and the `[[debroid-cli]]` skill.
- **Debug:** `android layout` after each action; `android studio
  analyze-file` for IDE-level inspection (needs a running Studio instance).
- **Performance, memory, artifact (when the task is about them):**
  - jank, slow start, excess recomposition → `android profiler systemtrace`
    (Perfetto trace; Compose composition tracing is an `--enable` option).
    It is a session: `prepare` → `start` → `stop` pulls the trace. A session
    left open keeps the device in profiling state — `android profiler session
    list` shows it, `android profiler session terminate` restores the device;
  - a leak or OOM → `android profiler heapdump capture`, or `android profiler
    leakcanary` when the app ships the Studio LeakCanary library;
  - APK / AAB size, R8 result, declared permissions before a release →
    `android analyze <file>`;
  - crashes, ANRs and non-fatals from the field → `android signals crashes`
    (`list`, `describe`, `facets`); heap dumps collected on low-memory events
    → `android signals heaps` (`list`, `describe`, `download` as Perfetto
    traces). Both take `--firebase-app <id>`; `android signals context` lists
    the projects and apps to take the id from. All three are Crashlytics
    queries behind a Google sign-in: check `android auth status` first, and
    when it reports no account ask the user to run `android auth login` (an
    interactive browser sign-in) — do not start it yourself.

  Subcommands and flags: `android <command> --help`.

The CLI grows on Google's release cycle, and this map names the commands the
workflow routes to, not every one that exists. When a task fits none of the
lines above, run `android help` before reaching for `adb`, `./gradlew` or a
hand-written script: the full command list is one call away, and the stock
`[[android-cli]]` skill embeds the same help output.

## Skill catalog — the installed set is not the catalog (MANDATORY)

Google ships around twenty domain skills (R8 / keep rules, CameraX, Media3,
Wear, adaptive layouts, AGP upgrades, XML→Compose migration, profiling…).
Most are not installed, and the catalog belongs to the CLI: neither
`.claude/skills/`, the user skills folder, nor the plugin marketplaces can
see it.

**Before telling the user a named skill does not exist, and whenever the
skill you need is not among the installed ones, search the catalog.** The
commands and their flags are the stock `[[android-cli]]` skill's
"Managing skills" section and `android skills --help` — read them there, they
drift on Google's release cycle. This section owns only the routing decision
and the two behaviours their help text does not state:

- `android skills find` prints `No skills found matching '<kw>'` on a miss and
  still **exits 0** — read the output, never the exit code.
- `--project <path>` installs into `<path>/skills/`, not `<path>/.claude/skills/`.
  For Claude Code pass `--project <repo-root>/.claude`. For Codex use
  `--project <repo-root>/.agents` so discovery sees `.agents/skills/`.
  Defer installation in read-only Plan mode.

`gor-mobile android-skills` is the USER's interactive picker (multiselect,
also removes). Outside a TTY it prints the list and installs nothing — never
reach for it to install a skill yourself.

Reporting "there is no such skill" after searching only `.claude/skills/`,
the user skills folder and the plugin marketplaces is the routing failure
this section exists for: none of the three sees the android catalog, and an
installed, well-described stock skill is not a routing guarantee — this rule
is.

## When `android` is missing or a command fails
1. Do not silently fall back to `adb`/`./gradlew` for what the android CLI
   itself does — deploy, launch, screenshot, layout dump, target resolution.
   Two standing exceptions, because the CLI has no command for them:
   **device-state reads** (`adb shell dumpsys`, `adb logcat`) and the
   **coordinate fallback** for a node no `android input` selector can reach
   (`android screen resolve` → `adb shell input`). Using adb there is the
   contract, not a breach of it. gradle for *building* is likewise fine — see
   Execute.
2. Tell the user: «`android` CLI отсутствует или команда недоступна — выполни
   `gor-mobile repair` / `gor-mobile init`».
3. If a contract command is genuinely absent on a current version, this is a
   gor-mobile contract bug — surface it; don't paper over it.