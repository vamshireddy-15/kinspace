# Local Windows setup notes

The general setup instructions are in the [root README](../../README.md). If Node.js is not already on PATH, the previously installed portable runtime can be used on this development machine:

```powershell
Set-Location 'C:\Users\shriy\Desktop\kinspace'
$runtime = 'C:\Users\shriy\Documents\Codex\2026-12-25\new-chat-3\work\runtime\node-v24.24.0-win-x64'
$env:Path = "$runtime;$env:Path"
node --version
npm.cmd ci --ignore-scripts
npm.cmd run dev
```

The portable path is specific to this machine. Other contributors should install the version of Node specified in package.json. Keep environment files private; see the deployment guide for environment setup.
