# Windows build

Use Windows x64, .NET Framework 4.x, PowerShell, Python 3.10 or newer and Node.js 24.14 or newer in the 24.x line. Put the official x64 node.exe and the matching license with component notices in C:\builds\runtime as node.exe and NODE-LICENSE.txt. Verify the executable’s OpenJS Foundation signature before distribution.

From the repository root, build and test the app. Choose a fresh output directory. The packaging script compiles the launcher and creates the portable ZIP with the runtime, source, guide and demo.

```powershell
npm ci
npm run verify
npm run test:browser
python windows/package.py C:\builds\nexcrm C:\builds\runtime
```

The Windows launcher only starts the loopback service. It passes no credentials to an external server. Its standard input pipe controls server lifetime. A second invocation signals the first instance to reopen the app. Run the packaged launcher with `--self-test` to start a temporary database and check the local server and web resources without opening a window. Exit code 0 means success.

A production publisher should sign the launcher with its own trusted certificate before distributing it to staff. Never disable Windows security controls to open a release.

## Regenerating the icons

The checked-in icons are ready to use. Run these commands only when changing the artwork.

```powershell
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $compiler /nologo /reference:System.Drawing.dll /out:windows\Brand.exe windows\Brand.cs
& .\windows\Brand.exe
```
