# Windows installer (desktop)

The web app in an Electron window. Installs without internet. Decision 96.

## Build

From the repo root, in PowerShell:

```powershell
cd desktop
npm install
npm run dist
```

Output: `desktop/release/UltraSim NDT Setup 0.1.0.exe`.

If the build fails with `!include: could not open file` and a path too long for Windows, map a short drive and build from there:

```powershell
subst Z: "C:\path\to\the\repo"
cd Z:\desktop
npm run dist
subst Z: /D
```

## Test

Silent install to a test folder: `"release\UltraSim NDT Setup 0.1.0.exe" /S /D=C:\temp\usd-test`. Uninstall: `"C:\temp\usd-test\Uninstall UltraSim NDT.exe" /S`.

## Notes

- The installer is not signed. Windows SmartScreen warns on first run. Code signing needs a certificate (owner decision).
- Projects are stored per Windows user, in the app's own data folder.
- `desktop/` is outside the npm workspaces, so `npm ci` and CI do not download Electron.
