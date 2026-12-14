# Builds tests/characterize.html from index.html without changing index.html.
# It exposes the prototype's block-scoped functions as window.__t and appends tests/characterize.js.
$root = Split-Path -Parent $PSScriptRoot
$html = [IO.File]::ReadAllText((Join-Path $root 'index.html'))
$tests = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'characterize.js'))
$expose = 'window.__t={S,C,MAT,PRE,GR,lamOf,vel,elemX,flawPts,scat,utScan,utCompute,genFMC,beam,delays,paCompute,tfmCompute,tofdGeo,tofdScan,tofdCompute,info};'
$pattern = 'requestAnimationFrame\(frame\);\r?\n\}\r?\n</script>'
if ($html -notmatch $pattern) { throw 'Injection point not found in index.html' }
$html = [regex]::Replace($html, $pattern, "requestAnimationFrame(frame);`n$expose`n}`n</script>")
$html = $html.Replace('</body>', "<script>`n$tests`n</script>`n</body>")
[IO.File]::WriteAllText((Join-Path $PSScriptRoot 'characterize.html'), $html, (New-Object Text.UTF8Encoding($false)))
Write-Output 'Built tests/characterize.html'
