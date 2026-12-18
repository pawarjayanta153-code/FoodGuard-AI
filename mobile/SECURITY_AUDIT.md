# Android workspace dependency audit

The Expo 58 workspace was audited after updating to `expo@58.0.22` on 2026-11-01. `npm audit` reported 11 moderate findings, with 0 high, 0 critical and 0 low; the reported dependency paths are in the Expo build/configuration toolchain. The package manager's compatible fix suggestion requires moving Expo to SDK 53, a major SDK downgrade that would conflict with the chosen SDK 58 packages. No forced downgrade or unsupported override was applied.

The underlying advisories include `glob` versions 9.0.0 through 14.0.1: canceled asynchronous traversal may continue filesystem work after an abort, which can consume CPU and I/O [1]. The audit also flags `minimatch` versions below 11.0.1 for potential resource amplification from attacker-controlled patterns [2]. These dependencies are used through Expo's tooling; this audit is not a security certification of an Android release. Review the current dependency tree and advisory status again before distributing an APK or store build.

After updating, Expo's `expo install --check` reported dependencies up to date, Expo Doctor passed 20/20 checks, and `expo export --platform android` generated a JavaScript bundle. Those results verify SDK compatibility and bundling, not remediation of transitive advisories. The app was not installed on a device, and its camera, push-token registration and delivered push behavior were not device-tested.

## References

[1]: https://github.com/advisories/GHSA-3g3m-2fjr-6pw4 "Glob: AbortSignal cancellation bypass allows post-timeout filesystem traversal"
[2]: https://github.com/advisories/GHSA-g3hv-75wg-m249 "Minimatch potential denial of service via globparts amplification"
