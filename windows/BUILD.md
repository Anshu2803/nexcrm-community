# Windows build

Build from the Community source directory on Windows x64 with .NET Framework 4.x, PowerShell, and the official Node.js 24 distribution. The distributed release uses Node v24.14.0 x64. Keep the upstream [Node.js license and component notices](https://github.com/nodejs/node/blob/v24.14.0/LICENSE) alongside the runtime. Verify the executable's OpenJS Foundation signature before distribution.

```powershell
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $compiler /nologo /reference:System.Drawing.dll /out:windows\Brand.exe windows\Brand.cs
& .\windows\Brand.exe
npm ci
npm run build
npm run demo
npm test
npm run test:views
& $compiler /nologo /target:winexe /optimize+ /platform:x64 /reference:System.Drawing.dll /reference:System.Windows.Forms.dll /win32icon:windows\NexCRM.ico '/out:Nex CRM.exe' windows\Launcher.cs
```

Place the launcher at the root of a fresh distribution directory. Copy the signed Node executable as `runtime/node.exe` and Node's license as `runtime/NODE-LICENSE.txt`. Copy the source tree and built dist assets into `app`. Exclude credentials, environment files, dependencies, deployment metadata, archives, databases, the launcher and the icon generator executable. Put the static demo and START-HERE.txt at the root.

The Windows launcher only starts the loopback service. It passes no credentials to an external server. Its standard input pipe controls server lifetime. A second invocation signals the first instance to reopen the app. Run the packaged launcher with `--self-test` to start a temporary database and check the local server and web resources without opening a window. Exit code 0 means success.

A production publisher should sign the launcher with its own trusted certificate before distributing it to staff. Never disable Windows security controls to open a release.


Run the packaging script after building and testing the app. Use Python 3.10 or later. The runtime directory must contain node.exe and NODE-LICENSE.txt.

```powershell
python windows/package.py C:\builds\nexcrm C:\builds\runtime
```
